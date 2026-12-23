import { test } from "node:test";
import assert from "node:assert/strict";
import { loadDashboard, LOW_STOCK_KG } from "../lib/dashboard";
import { axisMax, weeklyBars } from "../lib/dashboardChart";
import { shortRupees } from "../lib/format";

// 3.30 pm on 22 December in India, which starts at 18:30 UTC the day before.
const NOW = new Date("2026-12-22T10:00:00Z");

const paid = (at: string, total: number | string, items: object[] = [], id = at) => ({ id, total, createdAt: new Date(at), items });

const item = (productId: string, quantityKg: number | string, totalPrice: number | string, name = productId) => ({
  productId,
  quantityKg,
  totalPrice,
  product: { name },
});

const group = (status: string, paymentStatus: string, refundRequired: boolean, count: number) => ({
  status,
  paymentStatus,
  refundRequired,
  _count: { _all: count },
});

const groups = [
  group("PACKED", "COMPLETED", false, 3),
  group("PENDING", "COMPLETED", false, 2),
  group("PENDING", "PENDING", false, 10),
  group("CANCELLED", "COMPLETED", true, 4),
  group("PACKED", "COMPLETED", true, 1),
  group("DELIVERED", "COMPLETED", false, 20),
];

/** Stand-in that returns the given rows and records every query. */
function fakeDb(
  revenueRows: object[] = [],
  stock: object[] = [{ id: "p1", name: "Test", stockKg: "12.50" }],
  refunds: () => object[] = () => [],
  stays: () => number = () => 5
) {
  const calls: { name: string; args: any }[] = [];
  const answer = (name: string, result: (args: any) => unknown) => async (args: any) => {
    calls.push({ name, args });
    return result(args);
  };
  const db: any = {
    order: {
      // Only the revenue query selects no order number.
      findMany: answer("order.findMany", (args) => (args.select.orderNumber ? [] : revenueRows)),
      groupBy: answer("order.groupBy", () => groups),
    },
    orderRefund: { findMany: answer("orderRefund.findMany", refunds) },
    product: { findMany: answer("product.findMany", () => stock) },
    b2BInquiry: { count: answer("b2BInquiry.count", () => 2) },
    tourBooking: { count: answer("tourBooking.count", () => 4) },
    farmStayRequest: { count: answer("farmStayRequest.count", stays) },
    notificationLog: { count: answer("notificationLog.count", () => 3) },
  };
  return { db, calls };
}

test("a day starts at midnight in India", async () => {
  const { db } = fakeDb([paid("2026-12-21T18:29:00Z", 100), paid("2026-12-21T18:30:00Z", 7)]);
  const data = await loadDashboard(db, NOW);
  assert.deepEqual(data.revenue.today, { revenue: 7, orders: 1 });
  assert.deepEqual(data.days.slice(-2), [
    { date: "2026-12-21", revenue: 100, orders: 1 },
    { date: "2026-12-22", revenue: 7, orders: 1 },
  ]);
});

test("today changes at midnight in India, not in UTC", async () => {
  const before = await loadDashboard(fakeDb().db, new Date("2026-12-21T18:29:59Z"));
  const after = await loadDashboard(fakeDb().db, new Date("2026-12-21T18:30:00Z"));
  assert.equal(before.days[89].date, "2026-12-21");
  assert.equal(after.days[89].date, "2026-12-22");
});

test("the 7, 30 and 90 day windows include today", async () => {
  const { db } = fakeDb([
    paid("2026-12-22T01:00:00Z", 1),
    paid("2026-12-15T18:30:00Z", 10), // first day of the 7
    paid("2026-12-15T18:29:00Z", 100),
    paid("2026-11-22T18:30:00Z", 1000), // first day of the 30
    paid("2026-11-22T18:29:00Z", 10000),
    paid("2026-09-23T18:30:00Z", 100000), // first day of the 90
  ]);
  const { revenue } = await loadDashboard(db, NOW);
  assert.deepEqual(revenue.today, { revenue: 1, orders: 1 });
  assert.deepEqual(revenue[7], { revenue: 11, orders: 2 });
  assert.deepEqual(revenue[30], { revenue: 1111, orders: 4 });
  assert.deepEqual(revenue[90], { revenue: 111111, orders: 6 });
});

test("days without orders are filled with zero", async () => {
  const { days } = await loadDashboard(fakeDb().db, NOW);
  assert.equal(days.length, 90);
  assert.equal(days[0].date, "2026-09-24");
  assert.equal(days[89].date, "2026-12-22");
  assert.ok(days.every((day) => day.revenue === 0 && day.orders === 0));
});

test("money adds up without decimal drift", async () => {
  const { db } = fakeDb([paid("2026-12-22T01:00:00Z", "0.10"), paid("2026-12-22T02:00:00Z", "0.20")]);
  assert.equal((await loadDashboard(db, NOW)).revenue.today.revenue, 0.3);
});

const partRefund = (orderId: string, amount: string) => ({ orderId, amount, extraPayment: false });

test("part refunds come off their order's day, in paise", async () => {
  const rows = [paid("2026-12-22T01:00:00Z", "0.30", [], "a"), paid("2026-12-01T01:00:00Z", 100, [], "b")];
  const refunds = () => [partRefund("a", "0.10"), partRefund("b", "20.00"), partRefund("b", "5.50")];
  const { db, calls } = fakeDb(rows, [], refunds);
  const data = await loadDashboard(db, NOW);
  assert.deepEqual(data.revenue.today, { revenue: 0.2, orders: 1 });
  assert.deepEqual(data.revenue[30], { revenue: 74.7, orders: 2 });
  assert.equal(data.days.find((day) => day.date === "2026-12-01")!.revenue, 74.5);
  // Only refunds out of the totals counted: a second payment was never in them.
  const { where } = calls.find((call) => call.name === "orderRefund.findMany")!.args;
  assert.equal(where.extraPayment, false);
  assert.deepEqual(where.order, calls.find((call) => call.name === "order.findMany")!.args.where);
});

test("the dashboard loads before the refunds table exists, and not over another error", async () => {
  const failing = (code: string) =>
    fakeDb([paid("2026-12-22T01:00:00Z", 100)], [], () => {
      throw Object.assign(new Error(`Sample ${code}`), { code });
    }).db;
  assert.equal((await loadDashboard(failing("P2021"), NOW)).revenue.today.revenue, 100);
  await assert.rejects(loadDashboard(failing("P1001"), NOW), /P1001/);
});

test("the queries leave out unpaid, cancelled and refunded orders", async () => {
  const { db, calls } = fakeDb();
  await loadDashboard(db, NOW);
  const revenue = calls.find((call) => call.name === "order.findMany" && !call.args.select.orderNumber)!;
  assert.deepEqual(revenue.args.where, {
    paymentStatus: "COMPLETED",
    status: { notIn: ["CANCELLED", "REFUNDED"] },
    createdAt: { gte: new Date("2026-09-23T18:30:00Z"), lt: new Date("2026-12-22T18:30:00Z") },
  });
  const [toShip, refunds] = calls.filter((call) => call.name === "order.findMany" && call.args.orderBy?.createdAt === "asc");
  assert.deepEqual(toShip.args.where, {
    paymentStatus: "COMPLETED",
    status: { in: ["PENDING", "CONFIRMED", "PROCESSING", "PACKED"] },
  });
  assert.deepEqual(refunds.args.where, { refundRequired: true });
  const stock = calls.find((call) => call.name === "product.findMany")!;
  assert.deepEqual(stock.args.where, { isAvailable: true, stockKg: { lt: LOW_STOCK_KG } });
});

test("every status gets a count and stock is a number", async () => {
  const data = await loadDashboard(fakeDb().db, NOW);
  assert.equal(data.statuses.length, 9);
  assert.equal(data.statuses.find((item) => item.status === "PACKED")!.count, 4);
  assert.equal(data.statuses.find((item) => item.status === "PENDING")!.count, 12);
  assert.equal(data.statuses.find((item) => item.status === "SHIPPED")!.count, 0);
  assert.equal(data.lowStock[0].stockKg, 12.5);
});

test("orders to ship and to refund are counted from the same single query", async () => {
  const { db, calls } = fakeDb();
  const data = await loadDashboard(db, NOW);
  assert.equal(data.toShip.count, 6);
  assert.equal(data.refunds.count, 5);
  assert.deepEqual(calls.filter((call) => call.name === "order.groupBy").map((call) => call.args.by), [
    ["status", "paymentStatus", "refundRequired"],
  ]);
  // Each query can cost a trip to the database, so adding one should be a decision.
  assert.equal(calls.length, 11);
});

test("new enquiries and booked tours from today in India are counted", async () => {
  const { db, calls } = fakeDb();
  // Already 23 December in India.
  const data = await loadDashboard(db, new Date("2026-12-22T19:00:00Z"));
  assert.equal(data.newEnquiries, 2);
  assert.equal(data.upcomingTours, 4);
  assert.deepEqual(calls.find((call) => call.name === "b2BInquiry.count")!.args.where, { status: "NEW" });
  assert.deepEqual(calls.find((call) => call.name === "tourBooking.count")!.args.where, {
    status: "CONFIRMED",
    tourDate: { gte: new Date("2026-12-23T00:00:00Z") },
  });
});

test("new stay requests are counted, as none before their table exists, and not over another error", async () => {
  const { db, calls } = fakeDb();
  assert.equal((await loadDashboard(db, NOW)).newStays, 5);
  assert.deepEqual(calls.find((call) => call.name === "farmStayRequest.count")!.args.where, { status: "REQUESTED" });

  const failing = (code: string) =>
    fakeDb([], [], undefined, () => {
      throw Object.assign(new Error(`Sample ${code}`), { code });
    }).db;
  assert.equal((await loadDashboard(failing("P2021"), NOW)).newStays, 0);
  await assert.rejects(loadDashboard(failing("P1001"), NOW), /P1001/);
});

test("failed emails and ones cut off over 10 minutes ago are counted", async () => {
  const { db, calls } = fakeDb();
  assert.equal((await loadDashboard(db, NOW)).failedEmails, 3);
  assert.deepEqual(calls.find((call) => call.name === "notificationLog.count")!.args.where, {
    type: "EMAIL",
    body: { not: "" },
    OR: [{ status: "FAILED" }, { status: "PENDING", error: { lt: "attempt 2026-12-22T09:50:00.000Z" } }],
  });
});

test("top products are ranked by item value, with ties by name", async () => {
  const { db } = fakeDb([
    paid("2026-12-22T01:00:00Z", 999, [
      // One order can hold the same product twice.
      item("p2", "0.10", "0.10", "Beta"),
      item("p2", "0.20", "0.20", "Beta"),
      item("p1", "5.00", "0.30", "Alpha"),
      item("p3", 10, 500, "Gamma"),
    ]),
  ]);
  const { topProducts } = await loadDashboard(db, NOW);
  assert.deepEqual(topProducts[7], {
    products: [
      { id: "p3", name: "Gamma", kg: 10, revenue: 500 },
      { id: "p1", name: "Alpha", kg: 5, revenue: 0.3 },
      { id: "p2", name: "Beta", kg: 0.3, revenue: 0.3 },
    ],
    otherProducts: 0,
  });
});

test("only five products are listed, and each period has its own", async () => {
  const many = [1, 2, 3, 4, 5, 6, 7].map((n) => item(`p${n}`, 5, n * 100));
  const { db } = fakeDb([
    paid("2026-12-22T01:00:00Z", 2800, many),
    paid("2026-12-01T01:00:00Z", 5000, [item("older", 5, 5000)]),
    paid("2026-10-01T01:00:00Z", 9000, [item("oldest", 10, 9000)]),
  ]);
  const { topProducts } = await loadDashboard(db, NOW);
  const ids = (period: 7 | 30 | 90) => topProducts[period].products.map((product) => product.id);
  assert.deepEqual(ids(7), ["p7", "p6", "p5", "p4", "p3"]);
  assert.deepEqual(ids(30), ["older", "p7", "p6", "p5", "p4"]);
  assert.deepEqual(ids(90), ["oldest", "older", "p7", "p6", "p5"]);
  assert.equal(topProducts[7].otherProducts, 2);
  assert.equal(topProducts[90].otherProducts, 4);
});

test("stock that cannot fill the smallest box is sold out", async () => {
  const stock = ["0.00", "4.99", "5.00"].map((stockKg) => ({ id: stockKg, name: "Test", stockKg }));
  const { lowStock } = await loadDashboard(fakeDb([], stock).db, NOW);
  assert.deepEqual(lowStock.map((product) => product.soldOut), [true, true, false]);
});

test("weeks are counted back from today, so the first is shorter", async () => {
  const { days } = await loadDashboard(
    fakeDb([
      paid("2026-09-24T01:00:00Z", "0.10"),
      paid("2026-09-29T01:00:00Z", "0.20"), // last day of the first, six-day group
      paid("2026-12-16T01:00:00Z", 5),
      paid("2026-12-22T01:00:00Z", 7),
    ]).db,
    NOW
  );
  const weeks = weeklyBars(days);
  assert.equal(weeks.length, 13);
  assert.deepEqual(weeks[0], { key: "2026-09-24", label: weeks[0].label, revenue: 0.3, orders: 2 });
  assert.match(weeks[0].label, /^24–29 Sept?$/);
  assert.deepEqual(weeks[12], { key: "2026-12-16", label: "16–22 Dec", revenue: 12, orders: 2 });
  assert.equal(weeks[10].label, "2–8 Dec");
  assert.equal(weeks[9].label, "25 Nov – 1 Dec");
});

test("the chart tops out at a round number", () => {
  const cases = [[0, 1], [0.3, 0.3], [1, 1], [7, 8], [101, 150], [1250.5, 1500], [99999, 100000], [123456, 150000], [87654321, 100000000]];
  for (const [largest, top] of cases) assert.equal(axisMax(largest), top, String(largest));
});

test("axis amounts are short, the Indian way", () => {
  assert.deepEqual([0, 500, 750, 5000, 75000, 120000, 1500000, 25000000].map(shortRupees), [
    "₹0",
    "₹500",
    "₹750",
    "₹5k",
    "₹75k",
    "₹1.2L",
    "₹15L",
    "₹2.5Cr",
  ]);
});
