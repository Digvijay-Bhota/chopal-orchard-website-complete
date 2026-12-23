import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ChangeError } from "../lib/adminRecords";
import { isProblem, problemEmails } from "../lib/emailProblems";
import { EMAIL_KEPT_DAYS, runEmailCleanUp } from "../lib/emailRetention";
import { loadEmailProblems, resendEmail, sendEmail } from "../lib/notifications";

const NOW = new Date("2026-12-23T21:30:00Z");
const now = () => NOW;
const SECRET = "made-up-cron-secret";
const RIGHT = `Bearer ${SECRET}`;

/** Made this long before NOW, plus `ms`. */
const daysAgo = (days: number, ms = 0) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000 - ms);

let logged: string[];
let posts: number;
const saved = { ...process.env };

beforeEach(() => {
  logged = [];
  posts = 0;
  process.env.RESEND_API_KEY = "re_made_up";
  process.env.OWNER_ALERT_EMAIL = "owner@example.test";
  delete process.env.RESEND_BASE_URL;
  mock.method(globalThis, "fetch", async () => {
    posts += 1;
    return Response.json({ id: "sample-email" });
  });
  mock.method(console, "error", (...parts: unknown[]) => logged.push(parts.join(" ")));
});

afterEach(() => {
  mock.restoreAll();
  process.env = { ...saved };
});

const matches = (row: any, where: any): boolean =>
  Object.entries(where).every(([key, value]: [string, any]) => {
    if (key === "OR") return value.some((one: any) => matches(row, one));
    if (value && typeof value === "object") {
      return "not" in value ? row[key] !== value.not : row[key] !== null && row[key] < value.lt;
    }
    return row[key] === value;
  });

const pick = (row: any, select: object) => Object.fromEntries(Object.keys(select).map((key) => [key, row[key]]));

const row = (id: string, createdAt: Date, extra: object = {}) => ({
  id,
  type: "EMAIL",
  recipient: "buyer@example.test",
  subject: "Sample subject",
  body: "<p>Stored body</p>",
  status: "FAILED",
  error: "attempt 2026-09-01T00:00:00.000Z: Resend refused it",
  sentAt: null,
  createdAt,
  ...extra,
});

function fakeDb(...items: ReturnType<typeof row>[]) {
  const rows = new Map<string, any>(items.map((item) => [item.id, item]));
  const db: any = {
    notificationLog: {
      async create({ data }: any) {
        if (rows.has(data.id)) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        rows.set(data.id, { sentAt: null, createdAt: NOW, ...data });
        return { id: data.id };
      },
      async updateMany({ where, data }: any) {
        const found = [...rows.values()].filter((item) => matches(item, where));
        found.forEach((item) => Object.assign(item, data));
        return { count: found.length };
      },
      async findUnique({ where, select }: any) {
        const item = rows.get(where.id);
        return item ? pick(item, select) : null;
      },
      async count({ where }: any) {
        return [...rows.values()].filter((item) => matches(item, where)).length;
      },
      async findMany({ where, select }: any) {
        return [...rows.values()].filter((item) => matches(item, where)).map((item) => pick(item, select));
      },
    },
  };
  return { db, rows };
}

const cleanUp = (db: any, authorization: string | null = RIGHT, secret: string | undefined = SECRET) =>
  runEmailCleanUp(db, { authorization, secret, now });

const old = () => row("order-confirmation:o1", daysAgo(EMAIL_KEPT_DAYS + 1));
const refused = (message: RegExp) => (error: unknown) =>
  error instanceof ChangeError && error.status === 409 && message.test(error.message);

test("with no secret set everyone is refused and nothing is touched", async () => {
  const { db, rows } = fakeDb(old());
  db.notificationLog.updateMany = async () => assert.fail("touched the log");
  for (const secret of [undefined, "", "   "]) {
    for (const authorization of [null, "Bearer ", "Bearer undefined", `Bearer ${secret}`]) {
      const answer = await runEmailCleanUp(db, { authorization, secret, now });
      assert.equal(answer.status, 503, `${secret} ${authorization}`);
    }
  }
  assert.deepEqual(rows.get("order-confirmation:o1"), old());
});

test("a missing, wrong or other length header is turned away", async () => {
  const { db, rows } = fakeDb(old());
  db.notificationLog.updateMany = async () => assert.fail("touched the log");
  for (const header of [null, "", SECRET, "Bearer x", `Bearer ${SECRET}x`, RIGHT.slice(0, -1), RIGHT.toUpperCase()]) {
    assert.equal((await cleanUp(db, header)).status, 401, String(header));
  }
  assert.deepEqual(rows.get("order-confirmation:o1"), old());
  assert.ok(!logged.join("\n").includes(SECRET));
});

test("rows just over 90 days old are emptied once and kept", async () => {
  assert.equal(EMAIL_KEPT_DAYS, 90);
  const { db, rows } = fakeDb(
    row("owner-visit:exact", daysAgo(90)),
    row("owner-visit:over", daysAgo(90, 1), { status: "SENT", error: null, sentAt: daysAgo(90) }),
    row("owner-visit:new", daysAgo(89))
  );
  assert.deepEqual(await cleanUp(db), { status: 200, body: { blanked: 1 } });
  assert.deepEqual(
    rows.get("owner-visit:over"),
    row("owner-visit:over", daysAgo(90, 1), {
      recipient: "",
      subject: null,
      body: "",
      status: "SENT",
      error: null,
      sentAt: daysAgo(90),
    })
  );
  assert.deepEqual(rows.get("owner-visit:exact"), row("owner-visit:exact", daysAgo(90)));
  assert.equal(rows.size, 3);
  assert.deepEqual(await cleanUp(db), { status: 200, body: { blanked: 0 } });
});

test("an emptied row still stops the same email going again", async () => {
  const { db } = fakeDb(old());
  await cleanUp(db);
  const message = { id: "order-confirmation:o1", to: "buyer@example.test", subject: "Sample", html: "<p>Sample</p>" };
  assert.equal(await sendEmail(db, message), null);
  assert.equal(posts, 0);
});

test("an emptied row cannot be sent again, an owner alert included", async () => {
  const ids = ["order-confirmation:o1", "owner-order:o1"];
  const { db, rows } = fakeDb(...ids.map((id) => row(id, daysAgo(91))));
  await cleanUp(db);
  for (const id of ids) {
    await assert.rejects(resendEmail(db, { id }, { now }), refused(/address and text have been removed/), id);
    assert.equal(rows.get(id).recipient, "");
  }
  assert.equal(posts, 0);
});

test("emptied rows are not listed or counted as needing attention", async () => {
  const { db, rows } = fakeDb(
    row("owner-order:o1", daysAgo(91)),
    row("owner-order:o2", daysAgo(91), { status: "PENDING", error: "attempt 2026-09-01T00:00:00.000Z" }),
    row("owner-order:o3", daysAgo(1))
  );
  await cleanUp(db);
  const { items, total } = await loadEmailProblems(db, { page: 1 }, NOW);
  assert.deepEqual([total, items.map((item) => item.id)], [1, ["owner-order:o3"]]);
  // The dashboard counts with the same query, and isProblem agrees with it row by row.
  assert.equal(await db.notificationLog.count({ where: problemEmails(NOW) }), 1);
  assert.deepEqual([...rows.values()].map((item) => isProblem(item, NOW)), [false, false, true]);
});

test("a clean-up between the read and the claim stops the send", async () => {
  const { db, rows } = fakeDb(old());
  const read = db.notificationLog.findUnique;
  db.notificationLog.findUnique = async (args: any) => {
    const before = await read(args);
    await cleanUp(db);
    return before;
  };
  await assert.rejects(
    resendEmail(db, { id: "order-confirmation:o1" }, { now }),
    refused(/address and text have been removed/)
  );
  assert.equal(posts, 0);
  assert.deepEqual([rows.get("order-confirmation:o1").recipient, rows.get("order-confirmation:o1").body], ["", ""]);
});

test("a database error answers 500 and logs only what kind it was", async () => {
  const { db } = fakeDb();
  db.notificationLog.updateMany = async () => {
    throw Object.assign(new Error("Update of buyer@example.test failed"), { name: "SampleError", code: "P1001" });
  };
  assert.deepEqual(await cleanUp(db), { status: 500, body: { error: "Clean-up failed." } });
  assert.deepEqual(logged, ["[EMAIL_CLEAN_UP_FAILED] SampleError P1001"]);
});

test("the cron in vercel.json calls a route that exists, once a day", () => {
  const root = join(__dirname, "..");
  const { crons } = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
  assert.deepEqual(crons, [{ path: "/api/cron/email-log", schedule: "30 21 * * *" }]);
  assert.ok(existsSync(join(root, "app", crons[0].path, "route.ts")));
});
