/**
 * Cancelling a paid order and writing down refunds made by hand. Record only: nothing here
 * calls the payment provider or moves money. `db` is passed in so tests can use a fake.
 */

import { OrderStatus, PaymentStatus, type Prisma, type PrismaClient } from "@prisma/client";
import { ChangeError } from "./adminRecords";
import { TO_SHIP } from "./dashboard";
import { rupees } from "./format";
import { ADMIN_CANCEL_NOTE, secondPaymentsDue, TX_OPTIONS } from "./orders";
import { SearchError } from "./orderSearch";
import { isMissingTable, refundSelect, toPaise } from "./refunds";

type Db = Pick<PrismaClient, "$transaction">;

/** The first half of the lock's key for a reference; visits use 1001. */
const REFERENCE_LOCK = 1002;
/** The most the amount column holds. */
const MAX_AMOUNT = 99_999_999.99;

const NOT_READY = "Refunds cannot be recorded yet. Apply prisma/sql/003_order_refunds.sql to the database first.";

const isUnsent = (status: OrderStatus) => TO_SHIP.status.in.some((unsent) => unsent === status);
const referenceUsed = () => new ChangeError("A refund with that reference is already recorded.", 409);
const alreadyRefunded = () => new ChangeError("This order has already been refunded in full.", 409);

/** Makes everyone else who is changing this order wait until the transaction ends. */
async function lockOrder(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "orders" WHERE "id" = ${id} FOR UPDATE`;
}

/** Cancels a paid order that has not left, and puts its apples back in stock if asked. */
export async function cancelOrder(db: Db, id: string, body: unknown) {
  const { restock } = (body ?? {}) as { restock?: unknown };
  if (typeof restock !== "boolean") throw new SearchError("Say whether to put the apples back in stock.");

  return db.$transaction(async (tx) => {
    await lockOrder(tx, id);
    const order = await tx.order.findUnique({
      where: { id },
      select: {
        status: true,
        paymentStatus: true,
        refundReason: true,
        items: { select: { productId: true, quantityKg: true } },
      },
    });
    if (!order) throw new ChangeError("Order not found.", 404);
    if (order.paymentStatus === PaymentStatus.REFUNDED) throw alreadyRefunded();
    if (order.paymentStatus !== PaymentStatus.COMPLETED) throw new ChangeError("This order has not been paid.", 409);
    if (order.status === OrderStatus.CANCELLED) throw new ChangeError("This order is already cancelled.", 409);
    if (!isUnsent(order.status)) {
      throw new ChangeError("This order has already been sent, so it cannot be cancelled.", 409);
    }

    const cancelled = {
      status: OrderStatus.CANCELLED,
      refundRequired: true,
      // What is there may be about a second payment, so it stays.
      refundReason: order.refundReason ? `${order.refundReason}. ${ADMIN_CANCEL_NOTE}` : ADMIN_CANCEL_NOTE,
    };
    // Only one caller can claim the order, and only that one puts stock back.
    const claim = await tx.order.updateMany({
      where: { id, status: { in: TO_SHIP.status.in }, paymentStatus: PaymentStatus.COMPLETED },
      data: cancelled,
    });
    if (claim.count !== 1) throw new ChangeError("This order just changed. Refresh and try again.", 409);

    if (restock) {
      const hundredths = new Map<string, number>();
      for (const item of order.items) {
        const kg = Math.round(Number(item.quantityKg) * 100);
        hundredths.set(item.productId, (hundredths.get(item.productId) ?? 0) + kg);
      }
      // Sorted, as when stock is taken, to avoid deadlocks.
      for (const productId of [...hundredths.keys()].sort()) {
        await tx.product.update({
          where: { id: productId },
          data: { stockKg: { increment: hundredths.get(productId)! / 100 } },
        });
      }
    }
    return { id, ...cancelled };
  }, TX_OPTIONS);
}

function readRefund(body: unknown) {
  const { reference, amount, extraPayment = false } = (body ?? {}) as Record<string, unknown>;
  const text = typeof reference === "string" ? reference.trim() : "";
  if (!/^[\x20-\x7e]{4,100}$/.test(text)) {
    throw new SearchError("Enter the refund reference: 4 to 100 letters, numbers or symbols.");
  }
  if (typeof amount !== "number" || !(amount > 0 && amount <= MAX_AMOUNT) || toPaise(amount) / 100 !== amount) {
    throw new SearchError("Enter the amount in rupees, above 0, with at most 2 decimals.");
  }
  if (typeof extraPayment !== "boolean") throw new SearchError("Say which payment was refunded.");
  return { reference: text, amount, extraPayment };
}

/** Writes down a refund that has already been made. */
export async function recordRefund(db: Db, id: string, body: unknown) {
  const { reference, amount, extraPayment } = readRefund(body);
  const paise = toPaise(amount);

  try {
    return await db.$transaction(async (tx) => {
      await lockOrder(tx, id);
      const order = await tx.order.findUnique({
        where: { id },
        select: { status: true, paymentStatus: true, total: true, refundRequired: true, refundReason: true },
      });
      if (!order) throw new ChangeError("Order not found.", 404);
      const refunded = order.paymentStatus === PaymentStatus.REFUNDED;
      if (!refunded && order.paymentStatus !== PaymentStatus.COMPLETED) {
        throw new ChangeError("Only a paid order can have a refund.", 409);
      }

      // Two orders cannot take the same reference at once. $executeRaw, as for the visit lock.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${REFERENCE_LOCK}::int4, hashtext(lower(${reference})))`;
      const earlier = await tx.orderRefund.findMany({
        where: { orderId: id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: refundSelect,
      });
      // The unique index minds case, so look without it.
      const used = await tx.$queryRaw<unknown[]>`
        SELECT "id" FROM "order_refunds" WHERE lower("reference") = lower(${reference}) LIMIT 1`;
      if (used.length) throw referenceUsed();

      const totalPaise = toPaise(order.total);
      let paidBack = 0;
      for (const refund of earlier) if (!refund.extraPayment) paidBack += toPaise(refund.amount);
      const due = secondPaymentsDue(order, earlier);

      if (extraPayment) {
        if (due === 0) throw new ChangeError("This order has no second payment waiting for a refund.", 409);
      } else {
        const left = totalPaise - paidBack;
        if (refunded || left <= 0) throw alreadyRefunded();
        if (paise > left) throw new ChangeError(`Only ${rupees(left / 100)} is left to refund on this order.`, 409);
        if (paise === left && isUnsent(order.status)) {
          throw new ChangeError("Cancel the order first. This would refund the whole order.", 409);
        }
        paidBack += paise;
      }

      const saved = await tx.orderRefund.create({
        data: { orderId: id, reference, amount, extraPayment },
        select: refundSelect,
      });
      const refunds = [...earlier, saved];

      const full = refunded || paidBack >= totalPaise;
      const stillDue = secondPaymentsDue(order, refunds);
      const change = {
        // A second payment's refund leaves the order as it is.
        ...(!extraPayment && full && { status: OrderStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED }),
        refundRequired: (order.status === OrderStatus.CANCELLED && !full) || stillDue > 0,
      };
      await tx.order.update({ where: { id }, data: change });

      return {
        id,
        status: order.status,
        paymentStatus: order.paymentStatus,
        ...change,
        refunds,
        secondPaymentDue: stillDue,
      };
    }, TX_OPTIONS);
  } catch (error) {
    if (isMissingTable(error)) throw new ChangeError(NOT_READY, 503);
    // The same reference, saved between the check and the insert.
    if ((error as { code?: string } | null)?.code === "P2002") throw referenceUsed();
    throw error;
  }
}
