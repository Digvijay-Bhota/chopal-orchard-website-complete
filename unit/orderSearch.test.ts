import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EXPORT_LIMIT,
  loadOrderExport,
  loadOrderPage,
  orderWhere,
  parseOrderSearch,
  PHONE_MATCH_LIMIT,
  readOrderSearch,
  SearchError,
} from "../lib/orderSearch";

const parse = (query: string) => parseOrderSearch(new URLSearchParams(query));

/** Stand-in that records queries. Phone lookups return the given ids. */
function fakeDb({ ids = [] as string[], orders = [] as object[], total = 0 } = {}) {
  const raw: { sql: string; values: unknown[] }[] = [];
  const found: any[] = [];
  const db: any = {
    orderRefund: { findMany: async () => [] },
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      raw.push({ sql: strings.join("?"), values });
      return ids.map((id) => ({ id }));
    },
    order: {
      count: async () => total,
      findMany: async (args: any) => {
        found.push(args);
        return orders;
      },
    },
  };
  return { db, raw, found };
}

const where = async (query: string, ids?: string[]) => (await orderWhere(fakeDb({ ids }).db, parse(query))).AND as any[];

test("no parameters mean every order, page 1", async () => {
  assert.deepEqual(await where(""), []);
  assert.equal(parse("").page, 1);
});

test("text matches order number and names, ignoring case", async () => {
  const { db, raw } = fakeDb();
  const [{ OR }] = (await orderWhere(db, parse("q=%20%20asha%20"))).AND as any[];
  const contains = { contains: "asha", mode: "insensitive" };
  assert.deepEqual(OR.slice(0, 3), [{ orderNumber: contains }, { guestName: contains }, { shippingName: contains }]);
  assert.equal(raw.length, 0);
});

test("search text is limited to 100 characters", () => {
  assert.equal(parse(`q=${"a".repeat(150)}`).q.length, 100);
});

test("a phone number is also matched on its digits, as a query parameter", async () => {
  const { db, raw } = fakeDb({ ids: ["o1"] });
  const [{ OR }] = (await orderWhere(db, parse(`q=${encodeURIComponent("+91 98765-43210")}`))).AND as any[];
  assert.deepEqual(OR.at(-1), { id: { in: ["o1"] } });
  assert.deepEqual(raw[0].values, ["%9876543210%", "%9876543210%", PHONE_MATCH_LIMIT + 1]);
  assert.match(raw[0].sql, /regexp_replace\("shippingPhone"/);
  assert.match(raw[0].sql, /regexp_replace\("guestPhone"/);
  assert.doesNotMatch(raw[0].sql, /9876/);
});

test("a few digits of a phone number are enough from four", async () => {
  const four = fakeDb();
  await orderWhere(four.db, parse("q=43%2021"));
  assert.equal(four.raw[0].values[0], "%4321%");

  for (const query of ["q=123", "q=CHP-1234", "q=98765a", "q=()--%20"]) {
    const { db, raw } = fakeDb();
    await orderWhere(db, parse(query));
    assert.equal(raw.length, 0, query);
  }
});

test("too many phone matches are refused rather than cut short", async () => {
  const ids = Array.from({ length: PHONE_MATCH_LIMIT + 1 }, (_, i) => `o${i}`);
  await assert.rejects(orderWhere(fakeDb({ ids }).db, parse("q=9999")), SearchError);
});

test("status filters, including the two views", async () => {
  assert.deepEqual(await where("status=SHIPPED"), [{ status: "SHIPPED" }]);
  assert.deepEqual(await where("status=refund"), [{ refundRequired: true }]);
  assert.deepEqual(await where("status=to-ship"), [
    { paymentStatus: "COMPLETED", status: { in: ["PENDING", "CONFIRMED", "PROCESSING", "PACKED"] } },
  ]);
});

test("dates are India days and the last day is included", async () => {
  assert.deepEqual(await where("from=2026-12-01&to=2026-12-31"), [
    { createdAt: { gte: new Date("2026-11-30T18:30:00Z"), lt: new Date("2026-12-31T18:30:00Z") } },
  ]);
  assert.deepEqual(await where("from=2026-12-22&to=2026-12-22"), [
    { createdAt: { gte: new Date("2026-12-21T18:30:00Z"), lt: new Date("2026-12-22T18:30:00Z") } },
  ]);
  assert.deepEqual(await where("from=2028-02-29"), [{ createdAt: { gte: new Date("2028-02-28T18:30:00Z") } }]);
  assert.deepEqual(await where("to=2026-01-01"), [{ createdAt: { lt: new Date("2026-01-01T18:30:00Z") } }]);
});

test("bad input is refused", () => {
  for (const query of [
    "status=PAID",
    "status=shipped",
    "from=2026-02-31",
    "from=2027-02-29",
    "to=2026-13-01",
    "to=2026-1-5",
    "from=yesterday",
    "from=2026-12-02&to=2026-12-01",
    "page=0",
    "page=-1",
    "page=1.5",
    "page=abc",
    "page=99999999",
  ]) {
    assert.throws(() => parse(query), SearchError, query);
  }
});

test("the search is read from a JSON body, never from the URL", async () => {
  const post = (body: string) =>
    readOrderSearch(new Request("http://localhost/api/orders?q=ignored&page=9", { method: "POST", body }));

  const search = await post(JSON.stringify({ q: " +91 90000 00000 ", status: "refund", from: "2026-12-01", page: "2" }));
  assert.deepEqual(search, parse(`q=${encodeURIComponent("+91 90000 00000")}&status=refund&from=2026-12-01&page=2`));
  assert.deepEqual(await post("{}"), parse(""));

  for (const body of ["", "not json", "null", "[]", '"text"', '{"q":9000000000}', '{"q":["a"]}', '{"page":"0"}']) {
    await assert.rejects(post(body), SearchError, body);
  }
});

test("filters combine", async () => {
  assert.equal((await where("q=asha&status=refund&from=2026-12-01")).length, 3);
});

test("a page holds 20 orders, newest first", async () => {
  const { db, found } = fakeDb({ total: 45 });
  const result = await loadOrderPage(db, parse("page=3"));
  assert.equal(found[0].skip, 40);
  assert.equal(found[0].take, 20);
  assert.deepEqual(found[0].orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
  assert.ok(!("razorpayPaymentId" in found[0].select));
  assert.deepEqual(result, { orders: [], total: 45, page: 3, pageSize: 20 });
});

test("an export is complete or refused", async () => {
  const full = fakeDb({ orders: Array.from({ length: EXPORT_LIMIT }, () => ({})) });
  assert.equal((await loadOrderExport(full.db, parse("page=4"))).length, EXPORT_LIMIT);
  assert.equal(full.found[0].skip, undefined);
  assert.ok(!("notes" in full.found[0].select) && !("paymentId" in full.found[0].select));

  const over = fakeDb({ orders: Array.from({ length: EXPORT_LIMIT + 1 }, () => ({})) });
  await assert.rejects(loadOrderExport(over.db, parse("")), /shorter date range/);
});
