import { test } from "node:test";
import assert from "node:assert/strict";
import { finalizePaidOrder } from "../lib/orders";

const NOW = new Date("2025-09-01T12:00:00Z");

/** In-memory stand-in for the few Prisma calls finalizePaidOrder makes. */
function fakeDb(opts: {
  stock: number;
  qty: number;
  heldByOthers?: number;
  holdExpiresAt?: Date | null;
  status?: string;
}) {
  const order: any = {
    id: "o1",
    razorpayOrderId: "rz1",
    razorpayPaymentId: null,
    paymentStatus: "PENDING",
    status: opts.status ?? "PENDING",
    refundRequired: false,
    holdExpiresAt: opts.holdExpiresAt ?? new Date(NOW.getTime() + 60_000),
    items: [{ productId: "p1", quantityKg: opts.qty }],
  };
  const product = { stockKg: opts.stock };
  const tx = {
    $queryRaw: async () => [],
    order: {
      updateMany: async ({ where, data }: any) => {
        if (order.paymentStatus !== where.paymentStatus || order.razorpayOrderId !== where.razorpayOrderId) {
          return { count: 0 };
        }
        Object.assign(order, data);
        return { count: 1 };
      },
      findUnique: async () => ({ ...order }),
      update: async ({ data }: any) => Object.assign(order, data),
    },
    orderItem: { aggregate: async () => ({ _sum: { quantityKg: opts.heldByOthers ?? 0 } }) },
    product: {
      findUnique: async () => ({ ...product }),
      update: async ({ data }: any) => {
        product.stockKg -= data.stockKg.decrement;
      },
    },
  };
  const db: any = { $transaction: (fn: any) => fn(tx) };
  return { db, order, product };
}

const pay = (db: any, id = "pay1") => finalizePaidOrder(db, "o1", "rz1", id, () => NOW);

test("takes stock once, however often the payment is reported", async () => {
  const f = fakeDb({ stock: 20, qty: 5 });
  assert.equal((await pay(f.db)).outcome, "paid");
  assert.equal((await pay(f.db)).outcome, "already_paid");
  assert.equal(f.product.stockKg, 15);
});

test("records a refund when stock has run out", async () => {
  const f = fakeDb({ stock: 3, qty: 5 });
  assert.equal((await pay(f.db)).outcome, "refund_required");
  assert.equal((await pay(f.db)).outcome, "refund_required");
  assert.equal(f.order.refundRequired, true);
  assert.equal(f.order.status, "CANCELLED");
  assert.equal(f.product.stockKg, 3);
});

test("a late payment cannot take stock held for someone else", async () => {
  const f = fakeDb({ stock: 10, qty: 5, heldByOthers: 8, holdExpiresAt: new Date(NOW.getTime() - 1) });
  assert.equal((await pay(f.db)).outcome, "refund_required");
  assert.equal(f.product.stockKg, 10);
});

test("a late payment succeeds if the stock is still free", async () => {
  const f = fakeDb({ stock: 10, qty: 5, holdExpiresAt: new Date(NOW.getTime() - 1) });
  assert.equal((await pay(f.db)).outcome, "paid");
});

test("payment on a cancelled order is flagged for refund", async () => {
  const f = fakeDb({ stock: 10, qty: 5, status: "CANCELLED" });
  assert.equal((await pay(f.db)).outcome, "refund_required");
});

test("a second, different payment is flagged without harming the order", async () => {
  const f = fakeDb({ stock: 10, qty: 5 });
  await pay(f.db);
  assert.equal((await pay(f.db, "pay2")).outcome, "duplicate_payment");
  assert.equal((await pay(f.db, "pay2")).outcome, "duplicate_payment");
  assert.equal(f.order.status, "PROCESSING");
  assert.equal(f.order.razorpayPaymentId, "pay1");
  assert.equal(f.order.refundReason.match(/pay2/g)!.length, 1);
  assert.equal(f.product.stockKg, 5);
});
