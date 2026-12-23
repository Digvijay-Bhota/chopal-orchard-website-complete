import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { databaseTarget, readOptions, runCleanUp } from "../lib/cleanTestData";

// Only the in-memory stand-in below is used: nothing is ever connected.

const NOW = new Date("2027-01-10T06:00:00Z");
const URL_WITH_SECRET = "postgresql://dbuser:s3cret-pass@db.example.test:6543/shopdata?pgbouncer=true";
const OLD = new Date("2026-12-01T10:00:00Z");
const NEW = new Date("2027-01-09T10:00:00Z");

/** Personal details that must never be printed. */
const PERSON = {
  guestName: "Private Person",
  guestPhone: "9111111111",
  guestEmail: "private@example.test",
  shippingAddress: "12 Hidden Lane",
  companyName: "Hidden Traders",
  recipient: "private@example.test",
  body: "Dear Private Person",
};

type Row = Record<string, any>;

const order = (id: string, extra: Row = {}): Row => ({
  id,
  orderNumber: `NO-${id}`,
  createdAt: OLD,
  status: "PENDING",
  paymentStatus: "PENDING",
  total: 640,
  holdExpiresAt: null,
  razorpayPaymentId: null,
  ...PERSON,
  ...extra,
});

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, rule]) => {
    if (key === "OR") return (rule as Row[]).some((part) => matches(row, part));
    const value = row[key];
    if (rule === null || typeof rule !== "object") return value === rule;
    return Object.entries(rule as Row).every(([op, wanted]) => {
      if (op === "in") return wanted.includes(value);
      if (op === "notIn") return !wanted.includes(value);
      if (op === "lt") return value !== null && value < wanted;
      if (op === "lte") return value !== null && value <= wanted;
      return assert.fail(`unexpected ${op}`);
    });
  });
}

const sample = () => ({
  order: [
    order("unpaid"),
    order("expired", { holdExpiresAt: new Date(NOW.getTime() - 1000) }),
    order("waiting", { holdExpiresAt: new Date(NOW.getTime() + 1000) }),
    order("paid", { status: "PROCESSING", paymentStatus: "COMPLETED", razorpayPaymentId: "pay_1" }),
    order("refunded", { status: "REFUNDED", paymentStatus: "REFUNDED" }),
    order("captured", { razorpayPaymentId: "pay_2" }),
    order("recent", { createdAt: NEW }),
  ],
  orderItem: ["unpaid", "expired", "waiting", "paid", "recent"].map((orderId) => ({ id: `line-${orderId}`, orderId })),
  orderRefund: [{ id: "refund-1", orderId: "refunded" }],
  tourBooking: [
    { id: "v1", bookingNumber: "TOUR-1", createdAt: OLD, status: "CONFIRMED", amount: 500, ...PERSON },
    { id: "v2", bookingNumber: "TOUR-2", createdAt: NEW, status: "CONFIRMED", amount: 500, ...PERSON },
  ],
  farmStayRequest: [
    { id: "s1", requestNumber: "STAY-1", createdAt: OLD, status: "DECLINED", ...PERSON },
    { id: "s2", requestNumber: "STAY-2", createdAt: NEW, status: "REQUESTED", ...PERSON },
  ],
  b2BInquiry: [{ id: "e1", inquiryNumber: "B2B-1", createdAt: OLD, status: "NEW", ...PERSON }],
  review: [{ id: "r1", createdAt: OLD, isFeatured: false, ...PERSON }],
  notificationLog: [{ id: "owner-visit:v1", createdAt: OLD, status: "SENT", ...PERSON }],
  batchTraceability: [{ id: "b1", batchCode: "SAMPLE-1", createdAt: NEW, isVerified: false }],
});
type Data = ReturnType<typeof sample>;

/** `missing` names tables that are not there. `beforeDelete` runs as the transaction starts. */
function fakeDb({ missing = [] as string[], beforeDelete = (_: Data) => {} } = {}) {
  const data = sample();
  const writes: string[] = [];
  const selected: string[] = [];
  let disconnected = 0;

  const table = (name: keyof Data) => {
    const check = () => {
      if (missing.includes(name)) throw Object.assign(new Error("no table"), { code: "P2021" });
    };
    const rows = () => data[name] as Row[];
    return {
      async findMany({ where, select }: any) {
        check();
        selected.push(...Object.keys(select));
        // Whole rows come back, so only what is printed decides what is seen.
        return rows().filter((row) => matches(row, where));
      },
      async count({ where }: any) {
        check();
        return rows().filter((row) => matches(row, where)).length;
      },
      async deleteMany({ where }: any) {
        check();
        writes.push(name);
        const gone = rows().filter((row) => matches(row, where));
        data[name] = rows().filter((row) => !gone.includes(row)) as any;
        if (name === "order") {
          // As the database cascades.
          for (const child of ["orderItem", "orderRefund"] as const) {
            data[child] = (data[child] as Row[]).filter((row) => !gone.some((o) => o.id === row.orderId)) as any;
          }
        }
        return { count: gone.length };
      },
    };
  };

  const db: any = Object.fromEntries(Object.keys(data).map((name) => [name, table(name as keyof Data)]));
  db.$transaction = async (work: (tx: any) => Promise<unknown>) => {
    writes.push("transaction");
    beforeDelete(data);
    return work(db);
  };
  db.$disconnect = async () => void disconnected++;
  return { db, data: () => data, writes, selected, disconnected: () => disconnected };
}

async function run(args: string[], fake = fakeDb(), url: string | null = URL_WITH_SECRET) {
  const lines: string[] = [];
  let connections = 0;
  const code = await runCleanUp(args, {
    url: url ?? undefined,
    connect: () => (connections++, fake.db),
    print: (line) => lines.push(line),
    now: () => NOW,
  });
  return { code, output: lines.join("\n"), connections };
}

const BEFORE = ["--before", "2027-01-01"];
const ids = (rows: Row[]) => rows.map((row) => row.id);

test("by default it lists and changes nothing", async () => {
  const fake = fakeDb();
  const { code, output } = await run(BEFORE, fake);
  assert.equal(code, 0);
  assert.deepEqual(fake.writes, []);
  assert.equal(fake.disconnected(), 1);
  assert.match(output, /Orders not paid: 2\n  NO-unpaid  2026-12-01  PENDING\/PENDING  ₹640\.00\n  NO-expired/);
  assert.match(output, /Paid orders, kept \(--include-paid deletes them\): 3/);
  assert.match(output, /never deleted: 1\n  NO-waiting/);
  assert.match(output, /Visit requests: 1\n  TOUR-1  2026-12-01  CONFIRMED  ₹500\.00/);
  assert.match(output, /Farm stay requests: 1\n  STAY-1  2026-12-01  DECLINED/);
  assert.match(output, /Wholesale enquiries: 1\n  B2B-1/);
  assert.match(output, /Reviews: 1/);
  assert.match(output, /Email log rows: 1\n  owner-visit:v1/);
  assert.doesNotMatch(output, /NO-recent|TOUR-2|STAY-2|SAMPLE-1/);
  assert.match(output, /Stock is not changed/);
  assert.match(output, /Nothing was changed/);
});

test("nothing about a person is printed or asked for", async () => {
  for (const args of [BEFORE, [...BEFORE, "--include-paid", "--confirm-delete"]]) {
    const fake = fakeDb();
    const { output } = await run(args, fake);
    for (const value of Object.values(PERSON)) assert.ok(!output.includes(value), value);
    for (const field of Object.keys(PERSON)) assert.ok(!fake.selected.includes(field), field);
  }
});

test("the host and database name are printed, never the user, password or full address", async () => {
  const { output } = await run(BEFORE);
  assert.match(output, /^Database host: db\.example\.test:6543\nDatabase name: shopdata\n/);
  assert.doesNotMatch(output, /dbuser|s3cret|postgresql:|pgbouncer/);

  for (const url of [null, "", "not an address", "https://dbuser:s3cret-pass@example.test/x"]) {
    const result = await run(BEFORE, fakeDb(), url);
    assert.equal(result.code, 1);
    assert.equal(result.connections, 0);
    assert.doesNotMatch(result.output, /dbuser|s3cret/);
  }
  assert.equal(databaseTarget(URL_WITH_SECRET)?.database, "shopdata");
});

test("on the Supabase pooler the project id is given, and never the password", () => {
  const pooler = "postgresql://postgres.abcd1234:s3cret-pass@aws-0-region.pooler.supabase.com:6543/postgres";
  assert.deepEqual(databaseTarget(pooler), {
    host: "aws-0-region.pooler.supabase.com:6543",
    database: "postgres",
    project: "abcd1234",
  });
  assert.deepEqual(databaseTarget("postgresql://postgres.abcd1234:x@db.example.test/a"), {
    host: "db.example.test",
    database: "a",
  });
});

test("with the flag it deletes what was listed, keeping paid orders and live holds", async () => {
  const fake = fakeDb();
  const { code, output } = await run([...BEFORE, "--confirm-delete"], fake);
  assert.equal(code, 0);
  const data = fake.data();
  assert.deepEqual(ids(data.order), ["waiting", "paid", "refunded", "captured", "recent"]);
  assert.deepEqual(ids(data.orderItem), ["line-waiting", "line-paid", "line-recent"]);
  assert.equal(data.orderRefund.length, 1);
  assert.deepEqual(ids(data.tourBooking), ["v2"]);
  assert.deepEqual(ids(data.farmStayRequest), ["s2"]);
  assert.match(output, /  farm stay requests: 1\n/);
  assert.equal(data.b2BInquiry.length + data.review.length + data.notificationLog.length, 0);
  assert.equal(data.batchTraceability.length, 1);
  assert.match(output, /Deleted:\n  orders: 2\n  order lines: 2\n  refund records: 0\n  visit requests: 1/);
  assert.match(output, /  email log rows: 1$/);
});

test("--include-paid deletes paid orders and their refunds, but never a live hold", async () => {
  const fake = fakeDb();
  const { output } = await run([...BEFORE, "--include-paid", "--confirm-delete"], fake);
  assert.deepEqual(ids(fake.data().order), ["waiting", "recent"]);
  assert.equal(fake.data().orderRefund.length, 0);
  assert.match(output, /  orders: 5\n  order lines: 3\n  refund records: 1/);
});

test("an order paid after being listed is kept", async () => {
  const fake = fakeDb({
    beforeDelete: (data) => {
      Object.assign(data.order[0], { paymentStatus: "COMPLETED", razorpayPaymentId: "pay_late" });
      data.order[1].holdExpiresAt = new Date(NOW.getTime() + 60_000);
    },
  });
  const { output } = await run([...BEFORE, "--only", "orders", "--confirm-delete"], fake);
  assert.ok(ids(fake.data().order).includes("unpaid"));
  assert.ok(ids(fake.data().order).includes("expired"));
  assert.ok(ids(fake.data().orderItem).includes("line-unpaid"));
  assert.match(output, /orders: 0 \(2 listed but kept/);
  assert.match(output, /order lines: 0/);
});

test("--only limits the kinds, and batches go only when named", async () => {
  const some = fakeDb();
  await run([...BEFORE, "--only", "visits,reviews", "--confirm-delete"], some);
  assert.deepEqual(some.writes, ["transaction", "tourBooking", "review"]);

  const named = fakeDb();
  const args = ["--only", "batches", "--batch", "sample-1", "--batch", "NONE-1", "--confirm-delete"];
  const { output } = await run([...BEFORE, ...args], named);
  assert.deepEqual(named.writes, ["transaction", "batchTraceability"]);
  assert.match(output, /Named batches: 1\n  SAMPLE-1  2027-01-09  not verified\n  No batch NONE-1\./);
});

test("it still works when a table is not there", async () => {
  const fake = fakeDb({ missing: ["orderRefund", "review"] });
  const { code, output } = await run([...BEFORE, "--include-paid", "--confirm-delete"], fake);
  assert.equal(code, 0);
  assert.match(output, /Reviews: no table in this database\./);
  assert.match(output, /  orders: 5\n  order lines: 3\n  refund records: 0/);
  assert.equal(fake.data().tourBooking.length, 1);
});

test("stay requests can be cleaned alone, and their table may not be there yet", async () => {
  const alone = fakeDb();
  await run([...BEFORE, "--only", "stays", "--confirm-delete"], alone);
  assert.deepEqual(alone.writes, ["transaction", "farmStayRequest"]);

  const before004 = fakeDb({ missing: ["farmStayRequest"] });
  const { code, output } = await run([...BEFORE, "--confirm-delete"], before004);
  assert.equal(code, 0);
  assert.match(output, /Farm stay requests: no table in this database\./);
  assert.ok(!before004.writes.includes("farmStayRequest"));
  assert.equal(before004.data().tourBooking.length, 1);
});

test("an unknown or malformed option fails before anything is connected", async () => {
  const bad = [
    [],
    ["--confirm-delete"],
    [...BEFORE, "--confirm-delet"],
    [...BEFORE, "--confirm-delete=true"],
    [...BEFORE, "--confirm-delete", "yes"],
    [...BEFORE, "--include-paid-orders"],
    ["--before=2027-01-01"],
    ["2027-01-01"],
    ["--before"],
    ["--before", "--confirm-delete"],
    ["--before", "2027-02-30"],
    ["--before", "01-01-2027"],
    ["--before", "2027-01-11"],
    [...BEFORE, ...BEFORE],
    [...BEFORE, "--only", "order"],
    [...BEFORE, "--only", "orders, visits"],
    [...BEFORE, "--only", ""],
    [...BEFORE, "--only", "batches"],
    [...BEFORE, "--only", "orders", "--only", "visits"],
    [...BEFORE, "--batch"],
    [...BEFORE, "--batch", "no spaces allowed"],
  ];
  for (const args of bad) {
    const result = await run(args);
    assert.equal(result.code, 1, args.join(" "));
    assert.equal(result.connections, 0, args.join(" "));
    assert.match(result.output, /Usage:/);
  }
});

test("the day starts at midnight in India, and may be today", () => {
  const options = readOptions(["--before", "2027-01-10"], NOW);
  assert.ok(typeof options !== "string");
  assert.deepEqual(options.cutoff, new Date("2027-01-09T18:30:00Z"));
  assert.equal(options.confirm, false);
});

test("a database error is reported by kind only, and it still disconnects", async () => {
  const fake = fakeDb();
  fake.db.tourBooking.findMany = async () => {
    throw Object.assign(new Error(`cannot reach ${URL_WITH_SECRET}`), { code: "P1001" });
  };
  const { code, output } = await run([...BEFORE, "--confirm-delete"], fake);
  assert.equal(code, 1);
  assert.match(output, /Failed: Error P1001/);
  assert.doesNotMatch(output, /s3cret|cannot reach/);
  assert.equal(fake.disconnected(), 1);
});

test("the command itself stops at an unknown option", () => {
  const root = join(__dirname, "..");
  const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/clean-test-data.ts", "--bogus"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: "postgresql://fake:fake@127.0.0.1:1/fake" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Unknown option: --bogus/);
});
