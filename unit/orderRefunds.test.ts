import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { ChangeError } from "../lib/adminRecords";
import { emailAfterPayment } from "../lib/emailEvents";
import { cancelOrder, recordRefund } from "../lib/orderRefunds";
import { finalizePaidOrder, secondPaymentNote } from "../lib/orders";
import { loadOrderExport, loadOrderPage, parseOrderSearch, SearchError } from "../lib/orderSearch";
import { readRefunds } from "../lib/refunds";

// ---------- Fake database ----------

const tick = () => new Promise<void>((done) => setImmediate(done));
const failed = (code: string) => Object.assign(new Error(`Sample ${code}`), { code });

const order = (id: string, extra: object = {}) => ({
  id,
  orderNumber: id,
  razorpayOrderId: `rz-${id}`,
  razorpayPaymentId: "pay_1",
  status: "PROCESSING",
  paymentStatus: "COMPLETED",
  total: 600,
  guestName: "Test Buyer",
  guestEmail: null,
  shippingName: "Test Buyer",
  shippingPhone: "9000000000",
  shippingAddress: "1 Test Road",
  shippingCity: "Testville",
  shippingState: "Test State",
  shippingPincode: "110001",
  refundRequired: false,
  refundReason: null as string | null,
  holdExpiresAt: null,
  items: [
    // The same apple twice, and out of id order.
    { productId: "p2", quantityKg: "5.00", product: { name: "Sample B" } },
    { productId: "p1", quantityKg: "10.00", product: { name: "Sample A" } },
    { productId: "p2", quantityKg: "0.10", product: { name: "Sample B" } },
  ],
  ...extra,
});

/** Row and advisory locks are held until the transaction ends, and a failed one is undone. */
function fakeDb(rows: ReturnType<typeof order>[] = [order("o1")], { tableMissing = false } = {}) {
  const orders = new Map<string, any>(rows.map((row) => [row.id, row]));
  const stock: Record<string, number> = { p1: 100, p2: 100 };
  const refunds: any[] = [];
  const restocked: string[] = [];
  const notifications: string[] = [];
  const queues = new Map<string, Promise<void>>();
  const faults: { productUpdate?: Error; create?: Error; read?: Error } = {};

  const matching = (where: any) =>
    refunds.filter((refund) => {
      if (typeof where.orderId === "string") return refund.orderId === where.orderId;
      return where.orderId.in.includes(refund.orderId);
    });

  const table = () => {
    if (tableMissing) throw failed("P2021");
  };

  function client(locks: Map<string, () => void>, undo: (() => void)[]) {
    async function lock(key: string) {
      if (locks.has(key)) return;
      const ahead = queues.get(key) ?? Promise.resolve();
      let release!: () => void;
      queues.set(key, new Promise<void>((done) => (release = done)));
      await ahead;
      locks.set(key, release);
    }
    const change = (row: any, data: object) => {
      const before = { ...row };
      undo.push(() => Object.assign(row, before));
      Object.assign(row, data);
    };
    const holds = (row: any, where: any) =>
      Object.entries(where).every(([key, value]: [string, any]) =>
        value?.in ? value.in.includes(row[key]) : row[key] === value
      );

    return {
      async $queryRaw(parts: TemplateStringsArray, ...values: any[]) {
        await tick();
        const sql = parts.join("?");
        if (sql.includes('FROM "order_refunds"')) {
          table();
          return refunds.filter((refund) => refund.reference.toLowerCase() === values[0].toLowerCase());
        }
        assert.match(sql, /FOR UPDATE$/);
        await lock(`${sql.includes('"orders"') ? "order" : "product"}:${values[0]}`);
        return [];
      },
      async $executeRaw(parts: TemplateStringsArray, ...values: any[]) {
        assert.match(parts.join("?"), /pg_advisory_xact_lock/);
        await lock(`reference:${values[1].toLowerCase()}`);
        return 1;
      },
      order: {
        async findUnique({ where }: any) {
          await tick();
          const row = orders.get(where.id);
          return row ? { ...row } : null;
        },
        async updateMany({ where, data }: any) {
          await lock(`order:${where.id}`);
          const row = orders.get(where.id);
          if (!row || !holds(row, where)) return { count: 0 };
          change(row, data);
          return { count: 1 };
        },
        async update({ where, data }: any) {
          await lock(`order:${where.id}`);
          change(orders.get(where.id), data);
          return { ...orders.get(where.id) };
        },
        async count() {
          return orders.size;
        },
        async findMany() {
          return [...orders.values()].map((row) => ({ ...row }));
        },
      },
      orderItem: { aggregate: async () => ({ _sum: { quantityKg: 0 } }) },
      product: {
        async findUnique({ where }: any) {
          return { stockKg: stock[where.id] };
        },
        async update({ where, data }: any) {
          await tick();
          if (faults.productUpdate && where.id === "p2") throw faults.productUpdate;
          const by = data.stockKg.increment ?? -data.stockKg.decrement;
          stock[where.id] += by;
          restocked.push(`${where.id}:${by}`);
          undo.push(() => (stock[where.id] -= by));
        },
      },
      orderRefund: {
        async findMany({ where }: any) {
          await tick();
          table();
          if (faults.read) throw faults.read;
          return matching(where).map((refund) => ({ ...refund }));
        },
        async create({ data }: any) {
          await tick();
          table();
          if (faults.create) throw faults.create;
          if (refunds.some((refund) => refund.reference === data.reference)) throw failed("P2002");
          const row = { id: `r${refunds.length + 1}`, createdAt: new Date("2026-12-23T10:00:00Z"), ...data };
          refunds.push(row);
          undo.push(() => refunds.splice(refunds.indexOf(row), 1));
          return { ...row };
        },
      },
      notificationLog: {
        async create({ data }: any) {
          if (notifications.includes(data.id)) throw failed("P2002");
          notifications.push(data.id);
          return { id: data.id };
        },
        updateMany: async () => ({ count: 1 }),
      },
    };
  }

  const db: any = {
    ...client(new Map(), []),
    async $transaction(work: (tx: unknown) => unknown) {
      const locks = new Map<string, () => void>();
      const undo: (() => void)[] = [];
      try {
        return await work(client(locks, undo));
      } catch (error) {
        undo.reverse().forEach((step) => step());
        throw error;
      } finally {
        locks.forEach((release) => release());
      }
    },
  };
  return { db, orders, stock, refunds, restocked, notifications, faults, get: (id = "o1") => orders.get(id) };
}

const refused = (status: number, message: RegExp) => (error: unknown) =>
  error instanceof ChangeError && error.status === status && message.test(error.message);

const cancel = (db: any, restock: unknown = false, id = "o1") => cancelOrder(db, id, { restock });
const refund = (db: any, reference: string, amount: number, extraPayment = false, id = "o1") =>
  recordRefund(db, id, { reference, amount, extraPayment });

/** How many of the calls went through; every other one must have been refused with a 409. */
async function winners(...calls: Promise<unknown>[]) {
  const results = await Promise.allSettled(calls);
  for (const result of results) {
    if (result.status === "rejected") assert.equal(result.reason.status, 409, String(result.reason));
  }
  return results.filter((result) => result.status === "fulfilled").length;
}

// ---------- Cancelling ----------

test("cancelling flags the refund and leaves stock alone unless asked", async () => {
  const f = fakeDb();
  const result = await cancel(f.db);
  assert.deepEqual(result, { id: "o1", status: "CANCELLED", refundRequired: true, refundReason: "Cancelled by admin" });
  assert.equal(f.get().status, "CANCELLED");
  assert.equal(f.get().paymentStatus, "COMPLETED");
  assert.deepEqual(f.restocked, []);
});

test("restocking adds each apple's total once, in id order", async () => {
  const f = fakeDb();
  await cancel(f.db, true);
  assert.deepEqual(f.restocked, ["p1:10", "p2:5.1"]);
});

test("a note about a second payment survives a cancellation", async () => {
  const f = fakeDb([order("o1", { refundRequired: true, refundReason: secondPaymentNote("pay_2") })]);
  await cancel(f.db);
  assert.equal(f.get().refundReason, `${secondPaymentNote("pay_2")}. Cancelled by admin`);
});

test("two cancels at once give one cancellation and one restock", async () => {
  const f = fakeDb();
  assert.equal(await winners(cancel(f.db, true), cancel(f.db, true)), 1);
  assert.deepEqual(f.restocked, ["p1:10", "p2:5.1"]);
  await assert.rejects(cancel(f.db, true), refused(409, /already cancelled/));
  assert.equal(f.restocked.length, 2);
});

test("only a paid order that has not left can be cancelled", async () => {
  for (const status of ["PENDING", "CONFIRMED", "PROCESSING", "PACKED"]) {
    const f = fakeDb([order("o1", { status })]);
    await cancel(f.db);
    assert.equal(f.get().status, "CANCELLED", status);
  }
  const cases: [object, RegExp][] = [
    [{ status: "SHIPPED" }, /already been sent/],
    [{ status: "OUT_FOR_DELIVERY" }, /already been sent/],
    [{ status: "DELIVERED" }, /already been sent/],
    [{ paymentStatus: "PENDING" }, /not been paid/],
    [{ status: "REFUNDED", paymentStatus: "REFUNDED" }, /already been refunded/],
  ];
  for (const [extra, message] of cases) {
    const f = fakeDb([order("o1", extra)]);
    await assert.rejects(cancel(f.db, true), refused(409, message));
    assert.deepEqual(f.restocked, []);
  }
  await assert.rejects(cancel(fakeDb().db, true, "none"), refused(404, /not found/));
});

test("restock must be a real true or false", async () => {
  for (const restock of [undefined, "true", 1, null]) {
    const f = fakeDb();
    await assert.rejects(cancel(f.db, restock === undefined ? null : restock), SearchError);
    assert.equal(f.get().status, "PROCESSING");
  }
});

test("a restock that fails leaves the order as it was", async () => {
  const f = fakeDb();
  f.faults.productUpdate = failed("P1001");
  await assert.rejects(cancel(f.db, true), /P1001/);
  assert.equal(f.get().status, "PROCESSING");
  assert.equal(f.get().refundRequired, false);
  assert.deepEqual(f.stock, { p1: 100, p2: 100 });
});

// ---------- Recording refunds ----------

test("a cancelled order refunded in full becomes refunded", async () => {
  const f = fakeDb();
  await cancel(f.db);
  const result = await refund(f.db, "  rfnd_Sample1  ", 600);
  assert.equal(f.refunds[0].reference, "rfnd_Sample1");
  assert.deepEqual(
    [result.status, result.paymentStatus, result.refundRequired, result.secondPaymentDue, result.refunds.length],
    ["REFUNDED", "REFUNDED", false, 0, 1]
  );
  assert.deepEqual([f.get().status, f.get().paymentStatus, f.get().refundRequired], ["REFUNDED", "REFUNDED", false]);
});

test("a cancelled order stays flagged until the whole total is refunded", async () => {
  const f = fakeDb();
  await cancel(f.db);
  await refund(f.db, "ref-one", 100);
  assert.deepEqual([f.get().status, f.get().refundRequired], ["CANCELLED", true]);
  await refund(f.db, "ref-two", 500);
  assert.deepEqual([f.get().status, f.get().refundRequired], ["REFUNDED", false]);
});

test("part refunds on a delivered order add up, in paise", async () => {
  const f = fakeDb([order("o1", { status: "DELIVERED", total: "0.30" })]);
  await refund(f.db, "ref-one", 0.1);
  assert.deepEqual([f.get().status, f.get().paymentStatus, f.get().refundRequired], ["DELIVERED", "COMPLETED", false]);
  await assert.rejects(refund(f.db, "ref-two", 0.21), refused(409, /Only ₹0.20 is left/));
  await refund(f.db, "ref-two", 0.2);
  assert.deepEqual([f.get().status, f.get().paymentStatus], ["REFUNDED", "REFUNDED"]);
  await assert.rejects(refund(f.db, "ref-three", 0.01), refused(409, /already been refunded/));
});

test("an unsent order takes a part refund, but must be cancelled before a full one", async () => {
  const f = fakeDb();
  await refund(f.db, "ref-one", 200);
  await assert.rejects(refund(f.db, "ref-two", 400), refused(409, /Cancel the order first/));
  assert.deepEqual([f.get().status, f.refunds.length], ["PROCESSING", 1]);
  await cancel(f.db);
  await refund(f.db, "ref-two", 400);
  assert.equal(f.get().status, "REFUNDED");
});

test("an unpaid order cannot have a refund", async () => {
  const f = fakeDb([order("o1", { paymentStatus: "PENDING", status: "CANCELLED" })]);
  await assert.rejects(refund(f.db, "ref-one", 1), refused(409, /Only a paid order/));
  await assert.rejects(refund(f.db, "ref-one", 1, false, "none"), refused(404, /not found/));
  assert.equal(f.refunds.length, 0);
});

test("bad references and amounts are refused", async () => {
  const f = fakeDb();
  const bad: object[] = [
    ...[undefined, "", "abc", "   abc   ", "a".repeat(101), "line\nbreak", "तीन-चार", 12345].map((reference) => ({
      reference,
      amount: 1,
    })),
    ...[undefined, 0, -1, 1.005, "5", NaN, Infinity, 1e9].map((amount) => ({ reference: "ref-one", amount })),
    { reference: "ref-one", amount: 1, extraPayment: "false" },
  ];
  for (const body of bad) await assert.rejects(recordRefund(f.db, "o1", body), SearchError, JSON.stringify(body));
  await assert.rejects(recordRefund(f.db, "o1", null), SearchError);
  assert.equal(f.refunds.length, 0);
});

test("a reference is used once across all orders, whatever its case", async () => {
  const f = fakeDb([order("o1"), order("o2")]);
  await refund(f.db, "rfnd_Sample", 1);
  for (const reference of ["rfnd_Sample", "RFND_SAMPLE", " rfnd_sample "]) {
    await assert.rejects(refund(f.db, reference, 1, false, "o2"), refused(409, /already recorded/));
  }
  const g = fakeDb([order("o1"), order("o2")]);
  assert.equal(await winners(refund(g.db, "rfnd_Same", 1), refund(g.db, "RFND_SAME", 1, false, "o2")), 1);
  assert.equal(g.refunds.length, 1);
});

test("the database refusing a reference reads the same as finding it", async () => {
  const f = fakeDb();
  f.faults.create = failed("P2002");
  await assert.rejects(refund(f.db, "ref-one", 1), refused(409, /already recorded/));
});

test("a double click records one refund", async () => {
  for (const second of ["ref-one", "ref-two"]) {
    const f = fakeDb([order("o1", { status: "CANCELLED", refundRequired: true })]);
    assert.equal(await winners(refund(f.db, "ref-one", 600), refund(f.db, second, 600)), 1);
    assert.equal(f.refunds.length, 1);
  }
});

test("two part refunds at once cannot pass the total", async () => {
  const f = fakeDb([order("o1", { status: "DELIVERED" })]);
  assert.equal(await winners(refund(f.db, "ref-one", 400), refund(f.db, "ref-two", 400)), 1);
  assert.equal(f.refunds.length, 1);
});

test("a cancel and a full refund at once never leave a refunded order unsent", async () => {
  const f = fakeDb();
  await Promise.allSettled([refund(f.db, "ref-one", 600), cancel(f.db, true), refund(f.db, "ref-two", 600)]);
  assert.equal(f.restocked.length, 2);
  assert.ok(["CANCELLED", "REFUNDED"].includes(f.get().status));
  assert.ok(f.refunds.length <= 1);
});

// ---------- Second payments ----------

const paidTwice = (extra: object = {}, ...payments: string[]) =>
  order("o1", {
    refundRequired: true,
    refundReason: (payments.length ? payments : ["pay_2"]).map(secondPaymentNote).join(". "),
    ...extra,
  });

test("a second payment's refund is only for an order that has one waiting", async () => {
  await assert.rejects(refund(fakeDb().db, "ref-one", 600, true), refused(409, /no second payment/));
  // Marked done before refunds were recorded.
  const old = fakeDb([paidTwice({ refundRequired: false })]);
  await assert.rejects(refund(old.db, "ref-one", 600, true), refused(409, /no second payment/));
});

test("a second payment's refund leaves the order alone and ignores its total", async () => {
  const f = fakeDb([paidTwice()]);
  const result = await refund(f.db, "ref-one", 750, true);
  assert.deepEqual([result.status, result.paymentStatus, result.refundRequired], ["PROCESSING", "COMPLETED", false]);
  assert.equal(f.refunds[0].extraPayment, true);
  await assert.rejects(refund(f.db, "ref-two", 750, true), refused(409, /no second payment/));
  // The whole total is still there to refund.
  await cancel(f.db);
  await refund(f.db, "ref-three", 600);
  assert.equal(f.get().status, "REFUNDED");
});

test("the flag stays while another second payment is waiting", async () => {
  const f = fakeDb([paidTwice({}, "pay_2", "pay_3")]);
  assert.equal((await refund(f.db, "ref-one", 600, true)).secondPaymentDue, 1);
  assert.equal(f.get().refundRequired, true);
  await refund(f.db, "ref-two", 600, true);
  assert.equal(f.get().refundRequired, false);
});

test("a second payment can be refunded after the order's own refund, or before", async () => {
  const after = fakeDb([paidTwice({ status: "CANCELLED" })]);
  assert.equal((await refund(after.db, "ref-one", 600)).refundRequired, true);
  assert.equal(after.get().status, "REFUNDED");
  await refund(after.db, "ref-two", 600, true);
  assert.equal(after.get().refundRequired, false);

  const before = fakeDb([paidTwice({ status: "CANCELLED" })]);
  assert.equal((await refund(before.db, "ref-one", 600, true)).refundRequired, true);
  assert.equal((await refund(before.db, "ref-two", 600)).refundRequired, false);
});

// ---------- Before the SQL is applied ----------

test("without the table, cancelling works and recording names the file", async () => {
  const f = fakeDb([order("o1")], { tableMissing: true });
  await cancel(f.db, true);
  assert.equal(f.restocked.length, 2);
  await assert.rejects(refund(f.db, "ref-one", 600), refused(503, /prisma\/sql\/003_order_refunds\.sql/));
  assert.deepEqual([f.get().status, f.get().paymentStatus], ["CANCELLED", "COMPLETED"]);
});

test("without the table, orders still list and export", async () => {
  const { db } = fakeDb([order("o1")], { tableMissing: true });
  const search = parseOrderSearch(new URLSearchParams());
  assert.deepEqual((await loadOrderPage(db, search)).orders.map((item: any) => item.refunds), [[]]);
  assert.deepEqual((await loadOrderExport(db, search)).map((item) => item.refunds), [[]]);
});

test("only a missing table reads as no refunds", async () => {
  const where = { orderId: "o1" };
  assert.deepEqual(await readRefunds(fakeDb([], { tableMissing: true }).db, where), []);
  const f = fakeDb();
  f.faults.read = failed("P1001");
  await assert.rejects(readRefunds(f.db, where), /P1001/);
  await assert.rejects(refund(f.db, "ref-one", 1), /P1001/);
});

test("the order list carries each order's refunds and second payments due", async () => {
  const f = fakeDb([paidTwice(), order("o2", { status: "DELIVERED" })]);
  await refund(f.db, "ref-one", 50, false, "o2");
  const { orders } = await loadOrderPage(f.db, parseOrderSearch(new URLSearchParams()));
  assert.deepEqual(
    orders.map((item: any) => [item.id, item.refunds.map((r: any) => r.reference), item.secondPaymentDue]),
    [["o1", [], 1], ["o2", ["ref-one"], 0]]
  );
});

// ---------- A payment reported again ----------

const report = (db: any, payment = "pay_1") => finalizePaidOrder(db, "o1", "rz-o1", payment);

test("a payment reported again after a cancel or refund moves no stock and alerts nobody", async () => {
  mock.method(console, "error", () => {});
  const f = fakeDb();
  await cancel(f.db, true);
  for (const reference of [null, "ref-one"]) {
    if (reference) await refund(f.db, reference, 600);
    const result = await report(f.db);
    assert.equal(result.outcome, "refund_required");
    await emailAfterPayment(f.db, result, "pay_1");
  }
  assert.deepEqual(f.restocked, ["p1:10", "p2:5.1"]);
  assert.deepEqual(f.notifications, []);
  assert.equal(f.get().refundRequired, false);
  mock.restoreAll();
});

test("a new second payment still alerts, and no longer once its refund is recorded", async () => {
  mock.method(console, "error", () => {});
  const f = fakeDb();
  await cancel(f.db);
  await refund(f.db, "ref-one", 600);
  const result = await report(f.db, "pay_2");
  assert.equal(result.outcome, "duplicate_payment");
  assert.equal(f.get().refundRequired, true);
  await emailAfterPayment(f.db, result, "pay_2");
  assert.deepEqual(f.notifications, ["owner-second-payment:pay_2"]);

  await refund(f.db, "ref-two", 600, true);
  f.notifications.length = 0;
  await emailAfterPayment(f.db, await report(f.db, "pay_2"), "pay_2");
  assert.deepEqual(f.notifications, []);
  assert.equal(f.get().refundRequired, false);
  mock.restoreAll();
});
