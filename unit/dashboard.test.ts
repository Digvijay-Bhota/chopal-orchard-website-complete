import { test } from "node:test";
import assert from "node:assert/strict";
import { loadDashboard, LOW_STOCK_KG } from "../lib/dashboard";

// 3.30 pm on 22 December in India, which starts at 18:30 UTC the day before.
const NOW = new Date("2026-12-22T10:00:00Z");

const paid = (at: string, total: number | string) => ({ total, createdAt: new Date(at) });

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
function fakeDb(revenueRows: object[] = []) {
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
    product: { findMany: answer("product.findMany", () => [{ id: "p1", name: "Test", stockKg: "12.50" }]) },
    b2BInquiry: { count: answer("b2BInquiry.count", () => 2) },
    tourBooking: { count: answer("tourBooking.count", () => 4) },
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
  assert.equal(before.days[29].date, "2026-12-21");
  assert.equal(after.days[29].date, "2026-12-22");
});

test("the 7 and 30 day windows include today", async () => {
  const { db } = fakeDb([
    paid("2026-12-22T01:00:00Z", 1),
    paid("2026-12-15T18:30:00Z", 10), // first day of the 7
    paid("2026-12-15T18:29:00Z", 100),
    paid("2026-11-22T18:30:00Z", 1000), // first day of the 30
  ]);
  const { revenue } = await loadDashboard(db, NOW);
  assert.deepEqual(revenue.today, { revenue: 1, orders: 1 });
  assert.deepEqual(revenue.week, { revenue: 11, orders: 2 });
  assert.deepEqual(revenue.month, { revenue: 1111, orders: 4 });
});

test("days without orders are filled with zero", async () => {
  const { days } = await loadDashboard(fakeDb().db, NOW);
  assert.equal(days.length, 30);
  assert.equal(days[0].date, "2026-11-23");
  assert.equal(days[29].date, "2026-12-22");
  assert.ok(days.every((day) => day.revenue === 0 && day.orders === 0));
});

test("money adds up without decimal drift", async () => {
  const { db } = fakeDb([paid("2026-12-22T01:00:00Z", "0.10"), paid("2026-12-22T02:00:00Z", "0.20")]);
  assert.equal((await loadDashboard(db, NOW)).revenue.today.revenue, 0.3);
});

test("the queries leave out unpaid, cancelled and refunded orders", async () => {
  const { db, calls } = fakeDb();
  await loadDashboard(db, NOW);
  const revenue = calls.find((call) => call.name === "order.findMany" && !call.args.select.orderNumber)!;
  assert.deepEqual(revenue.args.where, {
    paymentStatus: "COMPLETED",
    status: { notIn: ["CANCELLED", "REFUNDED"] },
    createdAt: { gte: new Date("2026-11-22T18:30:00Z"), lt: new Date("2026-12-22T18:30:00Z") },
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
  assert.equal(calls.length, 8);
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
