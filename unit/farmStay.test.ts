import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FarmStay from "../components/FarmStay";
import { ChangeError, changeStayStatus, loadStayPage, parseStaySearch, STAYS_NOT_SET_UP } from "../lib/adminRecords";
import { earliestCheckIn, nextStayStatuses } from "../lib/farmStay";
import { submitFarmStay } from "../lib/farmStayRequests";
import { farmStayOpen, STAY_CLOSED_MESSAGE } from "../lib/pause";
import { SearchError } from "../lib/orderSearch";

// 23 December in India. The next season starts on 1 September 2027.
const NOW = new Date("2026-12-23T10:00:00Z");
const day = (date: string) => new Date(`${date}T00:00:00Z`);

beforeEach(() => {
  process.env.FARM_STAY_OPEN = "true";
});

afterEach(() => {
  delete process.env.FARM_STAY_OPEN;
  mock.restoreAll();
});

type Row = {
  id: string;
  stayType: "ROOM" | "HALL";
  guestCount: number;
  checkIn: Date;
  checkOut: Date;
  status: string;
  [key: string]: unknown;
};

/** A stay already saved: `from` is the check-in date and `to` the check-out date. */
const held = (stayType: Row["stayType"], from: string, to: string, status = "REQUESTED", guestCount = 2): Row => ({
  id: randomUUID(),
  stayType,
  guestCount,
  checkIn: day(from),
  checkOut: day(to),
  status,
});

const pause = () => new Promise((done) => setTimeout(done, 20));

const noTable = () => {
  throw Object.assign(new Error("Table for guest@example.com does not exist"), { code: "P2021" });
};

/** A stand-in database whose advisory lock really makes transactions wait for each other. */
function fakeDb(rows: Row[] = [], { clashes = 0, locking = true, missing = false } = {}) {
  const log: string[] = [];
  const queues = new Map<string, Promise<unknown>>();
  let transactions = 0;

  const matches = (row: Row, where: any) =>
    (!where.status || (where.status.in ?? [where.status]).includes(row.status)) &&
    (!where.checkIn || row.checkIn < where.checkIn.lt) &&
    (!where.checkOut?.gt || row.checkOut > where.checkOut.gt) &&
    (!where.checkOut?.gte || row.checkOut >= where.checkOut.gte) &&
    (!where.checkOut?.lt || row.checkOut < where.checkOut.lt) &&
    (!where.id || (typeof where.id === "string" ? row.id === where.id : row.id !== where.id.not));

  const farmStayRequest = {
    async findMany({ where }: any) {
      if (missing) noTable();
      // Read before the wait, so without the lock two requests both see the same free places.
      const found = rows.filter((row) => matches(row, where));
      log.push("read");
      await pause();
      return found;
    },
    async count({ where }: any) {
      if (missing) noTable();
      return rows.filter((row) => matches(row, where)).length;
    },
    async create({ data }: any) {
      if (clashes-- > 0) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      log.push("create");
      rows.push({ id: randomUUID(), status: "REQUESTED", ...data });
      return { id: rows.at(-1)!.id };
    },
    async findUnique({ where }: any) {
      if (missing) noTable();
      return rows.find((row) => row.id === where.id) ?? null;
    },
    async updateMany({ where, data }: any) {
      if (missing) noTable();
      const found = rows.find((row) => row.id === where.id && row.status === where.status);
      if (found) Object.assign(found, data);
      log.push("update");
      return { count: found ? 1 : 0 };
    },
  };

  const db: any = {
    farmStayRequest,
    async $transaction(work: (tx: any) => Promise<unknown>) {
      transactions++;
      const releases: (() => void)[] = [];
      const tx = {
        farmStayRequest,
        async $executeRaw(parts: TemplateStringsArray, ...values: unknown[]) {
          assert.equal(parts.join("?"), "SELECT pg_advisory_xact_lock(?::int4, ?::int4)");
          const key = values.join(":");
          log.push(`lock ${key}`);
          if (!locking) return 1;
          const ahead = queues.get(key) ?? Promise.resolve();
          const mine = new Promise<void>((release) => releases.push(release));
          queues.set(key, ahead.then(() => mine));
          await ahead;
          return 1;
        },
      };
      try {
        return await work(tx);
      } finally {
        releases.forEach((release) => release());
      }
    },
  };
  return { db, rows, log, transactions: () => transactions };
}

const valid = {
  guestName: "Test Guest",
  guestEmail: "guest@example.com",
  guestPhone: "9000000000",
  stayType: "ROOM",
  guestCount: 2,
  checkIn: "2027-09-10",
  nights: 1,
  mealsWanted: false,
};
const hall = (guestCount: number, more: object = {}) => ({ ...valid, stayType: "HALL", guestCount, ...more });

/** Each call comes from its own address, so the rate limit stays out of the way. */
async function send(db: any, body: object | string, now = NOW) {
  const response = await submitFarmStay(
    db,
    new Request("http://localhost/api/farm-stays", {
      method: "POST",
      headers: { "x-real-ip": randomUUID() },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    now
  );
  return { status: response.status, body: (await response.json()) as { error?: string; requestNumber?: string } };
}

test("only true opens farm stays", () => {
  for (const value of ["true", " TRUE ", "True"]) {
    process.env.FARM_STAY_OPEN = value;
    assert.equal(farmStayOpen(), true, value);
  }
  for (const value of ["", "  ", "false", "1", "yes", "on", "open", "truee"]) {
    process.env.FARM_STAY_OPEN = value;
    assert.equal(farmStayOpen(), false, value);
  }
  delete process.env.FARM_STAY_OPEN;
  assert.equal(farmStayOpen(), false);
});

test("closed, it answers 503 before the limit, the body or the database", async () => {
  delete process.env.FARM_STAY_OPEN;
  const untouchable: any = new Proxy({}, { get: (_, key) => assert.fail(`database used: ${String(key)}`) });
  const ip = randomUUID();
  const request = () =>
    new Request("http://localhost/api/farm-stays", { method: "POST", headers: { "x-real-ip": ip }, body: "{}" });
  // More than the limit of 5, none of them counted.
  for (let i = 0; i < 8; i++) {
    const sent = request();
    const response = await submitFarmStay(untouchable, sent, NOW);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { error: STAY_CLOSED_MESSAGE });
    assert.equal(sent.bodyUsed, false);
  }

  process.env.FARM_STAY_OPEN = "true";
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await submitFarmStay(untouchable, request(), NOW)).status);
  assert.deepEqual(statuses, [400, 400, 400, 400, 400, 429]);
});

test("a request is saved trimmed, with whole days, and only its number comes back", async () => {
  const { db, rows } = fakeDb();
  const { status, body } = await send(db, {
    ...valid,
    guestName: "  Test Guest  ",
    nights: 3,
    mealsWanted: true,
    specialRequests: "  ",
    status: "CONFIRMED",
    checkOut: "2027-12-01",
    id: "mine",
  });
  assert.equal(status, 201);
  assert.deepEqual(Object.keys(body), ["requestNumber"]);
  assert.match(body.requestNumber!, /^CHP-STAY-\d{6}$/);
  const { id, ...saved } = rows[0];
  assert.notEqual(id, "mine");
  assert.deepEqual(saved, {
    status: "REQUESTED",
    requestNumber: body.requestNumber,
    guestName: "Test Guest",
    guestEmail: "guest@example.com",
    guestPhone: "9000000000",
    stayType: "ROOM",
    guestCount: 2,
    checkIn: day("2027-09-10"),
    checkOut: day("2027-09-13"),
    mealsWanted: true,
    specialRequests: null,
  });
});

test("unusable fields and bodies are refused with a message for the field, without writing", async () => {
  const { db, transactions } = fakeDb();
  const guests = "Enter how many people, as a whole number.";
  const room = "A private room is for 2 to 3 people.";
  const beds = "Choose from 1 to 10 people for the hall.";
  const nights = "Choose from 1 to 3 nights.";
  const cases: [object, string][] = [
    [{ guestName: " a " }, "Enter your name, up to 100 characters."],
    [{ guestName: "a".repeat(101) }, "Enter your name, up to 100 characters."],
    [{ guestEmail: "not-an-email" }, "Enter a valid email address."],
    [{ guestPhone: "  12345  " }, "Enter a valid phone number."],
    [{ guestPhone: "9".repeat(26) }, "Enter a valid phone number."],
    [{ stayType: "TENT" }, "Choose a private room or a bed in the hall."],
    [{ stayType: undefined }, "Choose a private room or a bed in the hall."],
    [{ guestCount: 2.5 }, guests],
    [{ guestCount: "2" }, guests],
    [{ guestCount: null }, guests],
    [{ guestCount: 1 }, room],
    [{ guestCount: 4 }, room],
    [{ stayType: "HALL", guestCount: 0 }, beds],
    [{ stayType: "HALL", guestCount: 11 }, beds],
    [{ nights: 0 }, nights],
    [{ nights: 4 }, nights],
    [{ nights: 1.5 }, nights],
    [{ nights: "1" }, nights],
    [{ mealsWanted: "true" }, "Say whether you want meals."],
    [{ mealsWanted: 1 }, "Say whether you want meals."],
    [{ specialRequests: "a".repeat(1001) }, "Keep the note under 1,000 characters."],
  ];
  for (const [change, error] of cases) {
    assert.deepEqual(await send(db, { ...valid, ...change }), { status: 400, body: { error } }, JSON.stringify(change));
  }
  for (const body of ["not json", "", "null", "[]", '"text"']) {
    assert.deepEqual(await send(db, body), { status: 400, body: { error: "The request could not be read." } }, body);
  }
  assert.equal(transactions(), 0);
});

test("a room takes 2 or 3 people, the hall 1 to 10, and meals may be left out", async () => {
  for (const body of [{ ...valid, guestCount: 3 }, hall(1), hall(10), { ...valid, mealsWanted: undefined }]) {
    const { db, rows } = fakeDb();
    assert.equal((await send(db, body)).status, 201, JSON.stringify(body));
    assert.equal(rows[0].mealsWanted, false);
  }
});

test("only real dates written as YYYY-MM-DD are accepted", async () => {
  const { db, rows } = fakeDb();
  for (const checkIn of ["2027-02-30", "2027-09-31", "2027-9-1", "10/09/2027", "2027-09-10T00:00:00Z", "", null, 1]) {
    const { status, body } = await send(db, { ...valid, checkIn });
    assert.deepEqual([status, body.error], [400, "Choose a valid check-in date."], String(checkIn));
  }
  assert.equal(rows.length, 0);
});

test("every night has to be from 1 September to 30 November", async () => {
  const season = "Stays are only for nights from 1 September to 30 November.";
  const status = async (checkIn: string, nights: number) => {
    const result = await send(fakeDb().db, { ...valid, checkIn, nights });
    if (result.status === 400) assert.equal(result.body.error, season, `${checkIn} ${nights}`);
    return result.status;
  };
  assert.equal(await status("2027-08-31", 1), 400);
  assert.equal(await status("2027-08-31", 2), 400);
  assert.equal(await status("2027-09-01", 1), 201);
  // Checking out on 1 December.
  assert.equal(await status("2027-11-30", 1), 201);
  assert.equal(await status("2027-11-28", 3), 201);
  assert.equal(await status("2027-11-30", 2), 400);
  assert.equal(await status("2027-11-29", 3), 400);
  assert.equal(await status("2027-12-01", 1), 400);
  assert.equal(await status("2027-03-10", 1), 400);
});

test("a date cannot be past in India, or more than a year ahead", async () => {
  // One minute before and at midnight in India.
  const before = new Date("2027-09-09T18:29:00Z");
  const after = new Date("2027-09-09T18:30:00Z");
  const on = async (checkIn: string, now: Date) => (await send(fakeDb().db, { ...valid, checkIn }, now)).body.error ?? "";
  assert.equal(await on("2027-09-09", before), "");
  assert.equal(await on("2027-09-09", after), "That date has passed. Please choose today or a later date.");
  assert.equal(await on("2027-09-10", after), "");
  assert.equal(await on("2028-09-10", after), "");
  assert.equal(await on("2028-09-11", after), "Choose a date within a year from today.");
});

test("a third room for a night is refused, naming the first full night", async () => {
  const { db, rows } = fakeDb([
    held("ROOM", "2027-09-11", "2027-09-13"),
    held("ROOM", "2027-09-12", "2027-09-14", "CONFIRMED", 3),
    // The hall does not use a room.
    held("HALL", "2027-09-10", "2027-09-13", "CONFIRMED", 10),
  ]);
  const { status, body } = await send(db, { ...valid, checkIn: "2027-09-10", nights: 3 });
  assert.equal(status, 409);
  assert.match(body.error!, /^Both rooms are taken for the night of Sun, 12 Sept?,? 2027\. Please choose other dates\.$/);
  assert.equal(rows.length, 3);
  // Only one room is taken on each of these nights.
  assert.equal((await send(db, { ...valid, checkIn: "2027-09-10", nights: 2 })).status, 201);
  assert.equal((await send(db, { ...valid, checkIn: "2027-09-13" })).status, 201);
});

test("the day one stay ends is free for the next to start", async () => {
  const { db } = fakeDb([held("ROOM", "2027-09-08", "2027-09-10"), held("ROOM", "2027-09-08", "2027-09-10")]);
  assert.equal((await send(db, { ...valid, checkIn: "2027-09-09" })).status, 409);
  assert.equal((await send(db, { ...valid, checkIn: "2027-09-10" })).status, 201);
  assert.equal((await send(db, { ...valid, checkIn: "2027-09-07" })).status, 201);
});

test("the hall holds 10 people on every night, and says what is left", async () => {
  const { db } = fakeDb([
    held("HALL", "2027-09-10", "2027-09-12", "REQUESTED", 4),
    held("HALL", "2027-09-11", "2027-09-12", "CONFIRMED", 5),
    // Rooms do not use hall places.
    held("ROOM", "2027-09-11", "2027-09-12"),
  ]);
  const two = await send(db, hall(2, { nights: 2 }));
  assert.equal(two.status, 409);
  assert.match(two.body.error!, /^Only 1 place is left in the hall for the night of Sat, 11 Sept?,? 2027\./);
  assert.equal((await send(db, hall(1, { nights: 2 }))).status, 201);
  assert.match((await send(db, hall(1, { checkIn: "2027-09-11" }))).body.error!, /^The hall is full for the night of/);
  assert.equal((await send(db, hall(5))).status, 201);
});

test("declined and cancelled requests hold nothing", async () => {
  const { db } = fakeDb([
    held("ROOM", "2027-09-10", "2027-09-11", "DECLINED"),
    held("ROOM", "2027-09-10", "2027-09-11", "CANCELLED"),
    held("HALL", "2027-09-10", "2027-09-11", "DECLINED", 10),
    held("HALL", "2027-09-10", "2027-09-11", "CANCELLED", 10),
  ]);
  for (const body of [valid, valid, hall(10)]) assert.equal((await send(db, body)).status, 201);
});

const statuses = (results: { status: number }[]) => results.map((result) => result.status).sort();

test("requests arriving together cannot take more than there is", async () => {
  const rooms = fakeDb();
  assert.deepEqual(statuses(await Promise.all([1, 2, 3].map(() => send(rooms.db, valid)))), [201, 201, 409]);
  assert.equal(rooms.rows.length, 2);
  // Each waits for the one before to finish before it reads.
  assert.deepEqual(rooms.log.filter((entry) => entry === "lock 1003:0").length, 3);

  const beds = fakeDb();
  assert.deepEqual(statuses(await Promise.all([1, 2, 3].map(() => send(beds.db, hall(4))))), [201, 201, 409]);
  assert.equal(beds.rows.reduce((sum, row) => sum + row.guestCount, 0), 8);

  // Different check-in dates that share one night.
  const shared = fakeDb([held("ROOM", "2027-09-12", "2027-09-13")]);
  const together = await Promise.all([
    send(shared.db, { ...valid, checkIn: "2027-09-10", nights: 3 }),
    send(shared.db, { ...valid, checkIn: "2027-09-12", nights: 3 }),
  ]);
  assert.deepEqual(statuses(together), [201, 409]);
});

test("the stand-in would double book without the lock, so the test above means something", async () => {
  const { db, rows } = fakeDb([], { locking: false });
  assert.deepEqual(statuses(await Promise.all([1, 2, 3].map(() => send(db, valid)))), [201, 201, 201]);
  assert.equal(rows.length, 3);
});

test("a request number that is taken is picked again, but not for ever", async (t) => {
  t.mock.method(console, "error", () => {});
  const again = fakeDb([], { clashes: 4 });
  assert.equal((await send(again.db, valid)).status, 201);
  assert.equal(again.transactions(), 5);

  const never = fakeDb([], { clashes: Infinity });
  assert.equal((await send(never.db, valid)).status, 500);
  assert.equal(never.transactions(), 5);
});

test("before the table is there a request is refused kindly, without logging the person", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const { db } = fakeDb([], { missing: true });
  assert.deepEqual(await send(db, valid), { status: 503, body: { error: STAY_CLOSED_MESSAGE } });
  assert.deepEqual(logged.mock.calls[0].arguments, ["[FARM_STAY_ERROR]", "Error", "P2021"]);

  const down = { $transaction: async () => Promise.reject(new Error(`failed for ${valid.guestEmail}`)) };
  assert.deepEqual(await send(down, valid), { status: 500, body: { error: "Could not send your request. Please try again." } });
  assert.ok(!JSON.stringify(logged.mock.calls.map((call) => call.arguments)).includes(valid.guestEmail));
});

// ---------- Admin ----------

const search = (query: string) => parseStaySearch(new URLSearchParams(query));

test("the list filters by status and dates, soonest first when upcoming", async () => {
  for (const query of ["status=NEW", "when=soon", "page=0"]) assert.throws(() => search(query), SearchError, query);
  const calls: any[] = [];
  const db: any = {
    farmStayRequest: {
      count: async () => 41,
      findMany: async (args: any) => (calls.push(args), []),
    },
  };
  // Already 11 September in India.
  const now = new Date("2027-09-10T19:00:00Z");
  assert.deepEqual(await loadStayPage(db, search("page=2"), now), { items: [], total: 41, page: 2, pageSize: 20 });
  await loadStayPage(db, search("when=upcoming&status=REQUESTED"), now);
  await loadStayPage(db, search("when=past"), now);
  assert.deepEqual(calls.map((call) => call.where), [
    {},
    { status: "REQUESTED", checkOut: { gte: day("2027-09-11") } },
    { checkOut: { lt: day("2027-09-11") } },
  ]);
  assert.deepEqual(calls[1].orderBy, [{ checkIn: "asc" }, { id: "asc" }]);
  assert.deepEqual(calls[2].orderBy, [{ checkIn: "desc" }, { id: "desc" }]);
  assert.equal(calls[0].skip, 20);
});

test("before the table is there the admin is told which file to apply", async () => {
  const { db } = fakeDb([], { missing: true });
  assert.deepEqual(await loadStayPage(db, search(""), NOW), {
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
    notice: STAYS_NOT_SET_UP,
  });
  assert.match(STAYS_NOT_SET_UP, /prisma\/sql\/004_farm_stay_requests\.sql/);
  for (const [status, from] of [["CONFIRMED", "REQUESTED"], ["REQUESTED", "DECLINED"]]) {
    await assert.rejects(changeStayStatus(db, "x", { status, from }), new ChangeError(STAYS_NOT_SET_UP, 503));
  }
});

test("only the offered status changes are made", async () => {
  assert.deepEqual(
    ["REQUESTED", "CONFIRMED", "DECLINED", "CANCELLED"].map(nextStayStatuses),
    [["CONFIRMED", "DECLINED"], ["CANCELLED"], ["REQUESTED"], ["REQUESTED"]]
  );
  const stay = held("ROOM", "2027-09-10", "2027-09-11");
  const { db, transactions } = fakeDb([stay]);
  for (const [status, from] of [
    ["CANCELLED", "REQUESTED"],
    ["REQUESTED", "REQUESTED"],
    ["DECLINED", "CONFIRMED"],
    ["CONFIRMED", "DECLINED"],
    ["CONFIRMED", "CANCELLED"],
    ["PAID", "REQUESTED"],
  ]) {
    await assert.rejects(changeStayStatus(db, stay.id, { status, from }), SearchError, `${from} ${status}`);
  }
  await assert.rejects(changeStayStatus(db, stay.id, null), SearchError);

  assert.deepEqual(await changeStayStatus(db, stay.id, { status: "CONFIRMED", from: "REQUESTED" }), {
    id: stay.id,
    status: "CONFIRMED",
  });
  // Someone else answered it first.
  await assert.rejects(
    changeStayStatus(db, stay.id, { status: "DECLINED", from: "REQUESTED" }),
    new ChangeError("This just changed. Refresh and try again.", 409)
  );
  await assert.rejects(changeStayStatus(db, "none", { status: "CANCELLED", from: "CONFIRMED" }), new ChangeError("Not found.", 404));
  await changeStayStatus(db, stay.id, { status: "CANCELLED", from: "CONFIRMED" });
  assert.equal(stay.status, "CANCELLED");
  // None of these needs the lock.
  assert.equal(transactions(), 0);
});

const reopen = (db: any, id: string, from = "DECLINED") => changeStayStatus(db, id, { status: "REQUESTED", from });

test("reopening takes the lock and needs room on every night", async () => {
  const declined = held("ROOM", "2027-09-10", "2027-09-12", "DECLINED");
  const fits = fakeDb([declined, held("ROOM", "2027-09-10", "2027-09-12"), held("ROOM", "2027-09-12", "2027-09-13")]);
  assert.deepEqual(await reopen(fits.db, declined.id), { id: declined.id, status: "REQUESTED" });
  assert.deepEqual(fits.log, ["lock 1003:0", "read", "update"]);

  const late = held("ROOM", "2027-09-10", "2027-09-12", "CANCELLED");
  const full = fakeDb([late, held("ROOM", "2027-09-11", "2027-09-12"), held("ROOM", "2027-09-11", "2027-09-13")]);
  await assert.rejects(reopen(full.db, late.id, "CANCELLED"), (error: ChangeError) => {
    assert.equal(error.status, 409);
    assert.match(error.message, /^Cannot reopen: both rooms are taken for the night of Sat, 11 Sept?,? 2027\.$/);
    return true;
  });
  assert.equal(late.status, "CANCELLED");

  const party = held("HALL", "2027-09-10", "2027-09-11", "DECLINED", 4);
  const beds = fakeDb([party, held("HALL", "2027-09-10", "2027-09-11", "CONFIRMED", 7)]);
  await assert.rejects(reopen(beds.db, party.id), /this request is for 4 and the hall has 3 of 10 places left/);
  await assert.rejects(reopen(beds.db, "missing"), new ChangeError("Not found.", 404));
});

test("a request is not counted against itself", async () => {
  const already = held("HALL", "2027-09-10", "2027-09-11", "REQUESTED", 8);
  await assert.rejects(reopen(fakeDb([already]).db, already.id), new ChangeError("This just changed. Refresh and try again.", 409));
});

test("two reopened at once, or one against a new request, cannot both take the last room", async () => {
  const declined = [1, 2].map(() => held("ROOM", "2027-09-10", "2027-09-11", "DECLINED"));
  const two = fakeDb([...declined, held("ROOM", "2027-09-10", "2027-09-11")]);
  const results = await Promise.allSettled(declined.map((stay) => reopen(two.db, stay.id)));
  assert.deepEqual(results.map((result) => result.status).sort(), ["fulfilled", "rejected"]);

  const old = held("ROOM", "2027-09-10", "2027-09-11", "DECLINED");
  const mixed = fakeDb([old, held("ROOM", "2027-09-10", "2027-09-11")]);
  const [again, fresh] = await Promise.allSettled([reopen(mixed.db, old.id), send(mixed.db, valid)]);
  assert.equal(mixed.rows.filter((row) => row.status === "REQUESTED").length, 2);
  assert.ok(again.status === "rejected" || (fresh.status === "fulfilled" && fresh.value.status === 409));
});

// ---------- Home page ----------

const section = (open: boolean) => renderToStaticMarkup(createElement(FarmStay, { open }));

test("the date field starts today in season, or on the next 1 September", () => {
  assert.equal(earliestCheckIn("2027-08-31"), "2027-09-01");
  assert.equal(earliestCheckIn("2027-09-01"), "2027-09-01");
  assert.equal(earliestCheckIn("2027-11-30"), "2027-11-30");
  assert.equal(earliestCheckIn("2027-12-01"), "2028-09-01");
  assert.equal(earliestCheckIn("2027-01-15"), "2027-09-01");
});

test("closed, the home page section has no form and says stays are not open", () => {
  const html = section(false);
  assert.match(html, /Coming later/);
  assert.match(html, /Bookings are not open yet\./);
  assert.doesNotMatch(html, /<form|<input/);
});

test("open, it has the form with the same prices and works out no total", () => {
  const html = section(true);
  assert.doesNotMatch(html, /Coming later|not open yet/);
  for (const text of ["₹1,000 to ₹1,200 a night", "₹500 per person", "₹300 to ₹350 per person"]) {
    assert.ok(html.includes(text) && section(false).includes(text), text);
  }
  for (const id of ["stay-type", "stay-guests", "stay-check-in", "stay-nights", "stay-name", "stay-phone", "stay-email", "stay-note"]) {
    assert.ok(html.includes(`<label for="${id}"`), id);
  }
  assert.match(html, /<input id="stay-guests"[^>]* type="number" min="2" max="3"/);
  assert.match(html, /We agree the final price when we confirm\. You pay nothing online\./);
  assert.doesNotMatch(html, /Total/);
});
