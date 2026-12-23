import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ChangeError, changeBookingStatus } from "../lib/adminRecords";
import { submitVisit } from "../lib/visits";

// Already 23 December in India.
const NOW = new Date("2026-12-22T19:00:00Z");
const DAY = "2027-03-10";

type Row = { id: string; bookingNumber: string; tourDate: Date; guestCount: number; status: string; [key: string]: unknown };

const row = (guestCount: number, status = "CONFIRMED", tourDate = `${DAY}T00:00:00Z`): Row => ({
  id: randomUUID(),
  bookingNumber: randomUUID(),
  tourDate: new Date(tourDate),
  guestCount,
  status,
});

const pause = () => new Promise((done) => setTimeout(done, 20));

/** A stand-in database whose advisory lock really makes transactions wait for each other. */
function fakeDb(rows: Row[] = [], { clashes = 0 } = {}) {
  const log: string[] = [];
  const queues = new Map<string, Promise<unknown>>();
  let transactions = 0;

  const tourBooking = {
    async aggregate({ where }: any) {
      const { gte, lt } = where.tourDate;
      const sum = rows
        .filter((item) => item.tourDate >= gte && item.tourDate < lt)
        .filter((item) => item.status !== where.status.not && item.id !== where.id?.not)
        .reduce((total, item) => total + item.guestCount, 0);
      log.push("sum");
      // The total is read before this wait, so without the lock two requests both see the same one.
      await pause();
      return { _sum: { guestCount: sum } };
    },
    async create({ data }: any) {
      if (clashes-- > 0) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      log.push("create");
      rows.push({ id: randomUUID(), status: "CONFIRMED", ...data });
      return { id: rows.at(-1)!.id };
    },
    async findUnique({ where }: any) {
      return rows.find((item) => item.id === where.id) ?? null;
    },
    async updateMany({ where, data }: any) {
      const item = rows.find((found) => found.id === where.id && found.status === where.status);
      if (item) Object.assign(item, data);
      log.push("update");
      return { count: item ? 1 : 0 };
    },
  };

  const db: any = {
    tourBooking,
    async $transaction(work: (tx: any) => Promise<unknown>) {
      transactions++;
      const releases: (() => void)[] = [];
      const tx = {
        tourBooking,
        async $executeRaw(parts: TemplateStringsArray, ...values: unknown[]) {
          assert.equal(parts.join("?"), "SELECT pg_advisory_xact_lock(?::int4, ?::int4)");
          const key = values.join(":");
          const ahead = queues.get(key) ?? Promise.resolve();
          const mine = new Promise<void>((release) => releases.push(release));
          queues.set(key, ahead.then(() => mine));
          await ahead;
          log.push(`lock ${key}`);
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
  visitDate: DAY,
  guestsCount: 2,
};

/** Each call comes from its own address, so the rate limit stays out of the way. */
async function send(db: any, body: object | string, now = NOW) {
  const response = await submitVisit(
    db,
    new Request("http://localhost/api/bookings", {
      method: "POST",
      headers: { "x-real-ip": randomUUID() },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    now
  );
  return { status: response.status, body: (await response.json()) as { error?: string; bookingNumber?: string } };
}

test("a request is saved as typed, trimmed, and only its number comes back", async () => {
  const { db, rows } = fakeDb();
  const { status, body } = await send(db, {
    ...valid,
    guestName: "  Test Guest  ",
    guestEmail: " guest@example.com ",
    specialNotes: "  ",
    status: "COMPLETED",
    amount: 1,
  });
  assert.equal(status, 201);
  assert.deepEqual(Object.keys(body), ["bookingNumber"]);
  assert.match(body.bookingNumber!, /^CHP-TOUR-\d{6}$/);
  const { id, ...saved } = rows[0];
  assert.deepEqual(saved, {
    status: "CONFIRMED",
    bookingNumber: body.bookingNumber,
    guestName: "Test Guest",
    guestEmail: "guest@example.com",
    guestPhone: "9000000000",
    tourDate: new Date(`${DAY}T00:00:00Z`),
    guestCount: 2,
    tourSlot: "MORNING_9AM",
    amount: 1000,
    specialRequests: null,
  });
});

test("today is judged by the date in India", async () => {
  // One minute before and at midnight in India.
  const before = new Date("2027-03-09T18:29:00Z");
  const after = new Date("2027-03-09T18:30:00Z");
  const on = async (visitDate: string, now: Date) => (await send(fakeDb().db, { ...valid, visitDate }, now)).status;
  assert.equal(await on("2027-03-09", before), 201);
  assert.equal(await on("2027-03-09", after), 400);
  assert.equal(await on("2027-03-10", after), 201);
  const { body } = await send(fakeDb().db, { ...valid, visitDate: "2027-03-08" }, after);
  assert.equal(body.error, "That date has passed. Please choose today or a later date.");
});

test("only real dates written as YYYY-MM-DD are accepted", async () => {
  const { db, rows } = fakeDb();
  for (const visitDate of [
    "2027-02-30",
    "2027-02-29",
    "2027-13-01",
    "2027-00-10",
    "2027-3-1",
    "10/03/2027",
    "2027-03-10T00:00:00Z",
    "2027-03-10 ",
    "March 10, 2027",
    "",
    1_800_000_000_000,
    null,
  ]) {
    const { status, body } = await send(db, { ...valid, visitDate });
    assert.equal(status, 400, String(visitDate));
    assert.equal(body.error, "Choose a valid visit date.", String(visitDate));
  }
  assert.equal(rows.length, 0);
  assert.equal((await send(db, { ...valid, visitDate: "2028-02-29" })).status, 201);
});

test("only the offered visit time is accepted, and it is the default", async () => {
  const { db, rows } = fakeDb();
  assert.equal((await send(db, { ...valid, tourSlot: "MORNING_9AM" })).status, 201);
  assert.equal((await send(db, valid)).status, 201);
  for (const tourSlot of ["AFTERNOON_2PM", "SUNSET_5PM", "NOON", "", null]) {
    const { status, body } = await send(db, { ...valid, tourSlot });
    assert.equal(status, 400, String(tourSlot));
    assert.equal(body.error, "That visit time is not offered.");
  }
  assert.deepEqual(rows.map((item) => item.tourSlot), ["MORNING_9AM", "MORNING_9AM"]);
});

test("unusable fields and bodies are refused without writing", async () => {
  const { db, transactions } = fakeDb();
  for (const change of [
    { guestName: " a " },
    { guestName: "a".repeat(101) },
    { guestEmail: "not-an-email" },
    { guestEmail: `${"a".repeat(250)}@example.com` },
    { guestPhone: "  12345  " },
    { guestPhone: "9".repeat(26) },
    { guestsCount: 0 },
    { guestsCount: 11 },
    { guestsCount: 2.5 },
    { guestsCount: "2" },
    { specialNotes: "a".repeat(1001) },
  ]) {
    const { status, body } = await send(db, { ...valid, ...change });
    assert.equal(status, 400, JSON.stringify(change));
    assert.ok(body.error);
  }
  for (const body of ["not json", "", "null", "[]", '"text"']) {
    assert.deepEqual(await send(db, body), { status: 400, body: { error: "The request could not be read." } }, body);
  }
  assert.equal(transactions(), 0);
});

test("a day takes exactly 10 guests over all bookings that are not cancelled", async () => {
  const { db, rows } = fakeDb([
    row(3, "CONFIRMED"),
    row(2, "COMPLETED"),
    // Saved with a time, as an older booking might be.
    row(1, "NO_SHOW", `${DAY}T14:00:00Z`),
    row(9, "CANCELLED"),
    row(9, "CONFIRMED", "2027-03-09T00:00:00Z"),
    row(9, "CONFIRMED", "2027-03-11T00:00:00Z"),
  ]);
  const before = rows.length;
  assert.deepEqual(await send(db, { ...valid, guestsCount: 5 }), {
    status: 409,
    body: { error: "Only 4 places are left on that day. Choose fewer guests or another date." },
  });
  assert.equal((await send(db, { ...valid, guestsCount: 3 })).status, 201);
  assert.match((await send(db, valid)).body.error!, /^Only 1 place is left/);
  assert.equal((await send(db, { ...valid, guestsCount: 1 })).status, 201);
  assert.deepEqual(await send(db, { ...valid, guestsCount: 1 }), {
    status: 409,
    body: { error: "That day is full. Please choose another date." },
  });
  assert.equal(rows.length, before + 2);
});

test("two requests at once cannot both take the same places", async () => {
  const { db, rows, log } = fakeDb();
  const results = await Promise.all([1, 2].map(() => send(db, { ...valid, guestsCount: 6 })));
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(rows.length, 1);
  // The second one waits for the first to finish before it counts.
  const lock = `lock 1001:${Date.parse(DAY) / 86_400_000}`;
  assert.deepEqual(log, [lock, "sum", "create", lock, "sum"]);
});

test("a booking number that is taken is picked again, but not for ever", async () => {
  const again = fakeDb([], { clashes: 4 });
  assert.equal((await send(again.db, valid)).status, 201);
  assert.equal(again.transactions(), 5);

  const never = fakeDb([], { clashes: Infinity });
  assert.equal((await send(never.db, valid)).status, 500);
  assert.equal(never.transactions(), 5);
});

test("other database failures answer 500 without the details", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const db = { $transaction: async () => Promise.reject(new Error(`failed for ${valid.guestEmail}`)) };
  assert.deepEqual(await send(db, valid), {
    status: 500,
    body: { error: "Could not send your request. Please try again." },
  });
  assert.ok(!JSON.stringify(logged.mock.calls.map((call) => call.arguments)).includes(valid.guestEmail));
});

test("the sixth request from one address in ten minutes is refused", async () => {
  const { db } = fakeDb();
  const ip = randomUUID();
  const statuses = [];
  for (let i = 0; i < 6; i++) {
    const request = new Request("http://localhost/api/bookings", { method: "POST", headers: { "x-real-ip": ip }, body: "" });
    statuses.push((await submitVisit(db, request, NOW)).status);
  }
  assert.deepEqual(statuses, [400, 400, 400, 400, 400, 429]);
});

const reopen = (db: any, id: string) => changeBookingStatus(db, id, { status: "CONFIRMED", from: "CANCELLED" });

test("a cancelled booking is reopened only if the day still has room", async () => {
  const cancelled = row(4, "CANCELLED");
  const fits = fakeDb([cancelled, row(6)]);
  assert.deepEqual(await reopen(fits.db, cancelled.id), { id: cancelled.id, status: "CONFIRMED" });
  assert.equal(cancelled.status, "CONFIRMED");
  assert.match(fits.log[0], /^lock /);
  assert.deepEqual(fits.log.slice(1), ["sum", "update"]);

  const late = row(4, "CANCELLED");
  const full = fakeDb([late, row(7)]);
  await assert.rejects(
    reopen(full.db, late.id),
    new ChangeError("Cannot reopen: this booking is for 4 and that day has 3 of 10 places left.", 409)
  );
  assert.equal(late.status, "CANCELLED");
});

test("two bookings reopened at once cannot both take the same places", async () => {
  const cancelled = [row(6, "CANCELLED"), row(6, "CANCELLED")];
  const { db, rows } = fakeDb(cancelled);
  const results = await Promise.allSettled(cancelled.map((item) => reopen(db, item.id)));
  assert.deepEqual(results.map((result) => result.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(rows.filter((item) => item.status === "CONFIRMED").length, 1);
});

test("reopening still needs the booking to be as the admin saw it", async () => {
  await assert.rejects(reopen(fakeDb().db, "missing"), new ChangeError("Not found.", 404));
  // Someone else reopened it first. It is not counted against itself.
  const already = row(8);
  await assert.rejects(reopen(fakeDb([already]).db, already.id), new ChangeError("This just changed. Refresh and try again.", 409));
});

test("reopening a completed or missed booking needs no check, as it already counts", async () => {
  for (const from of ["COMPLETED", "NO_SHOW"]) {
    const item = row(4, from);
    const { db, log, transactions } = fakeDb([item, row(10)]);
    await changeBookingStatus(db, item.id, { status: "CONFIRMED", from });
    assert.equal(item.status, "CONFIRMED");
    assert.deepEqual(log, ["update"]);
    assert.equal(transactions(), 0);
  }
});
