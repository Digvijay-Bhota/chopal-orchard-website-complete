import { OrderStatus, PaymentStatus, Prisma, PrismaClient } from "@prisma/client";

/** How long stock stays reserved for an unpaid order. */
export const HOLD_MINUTES = 15;

/** Buyers of one product queue on its row lock, so allow more than the defaults. */
export const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

type Tx = Prisma.TransactionClient;

/** Serialises everyone who is about to read or change this product's stock. */
export async function lockProduct(tx: Tx, productId: string) {
  await tx.$queryRaw`SELECT "id" FROM "products" WHERE "id" = ${productId} FOR UPDATE`;
}

/** Kilograms reserved by unpaid orders whose hold has not expired. */
export async function heldKg(tx: Tx, productId: string, now: Date, excludeOrderId?: string) {
  const held = await tx.orderItem.aggregate({
    _sum: { quantityKg: true },
    where: {
      productId,
      order: {
        paymentStatus: PaymentStatus.PENDING,
        status: { not: OrderStatus.CANCELLED },
        holdExpiresAt: { gt: now },
        ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
      },
    },
  });
  return Number(held._sum.quantityKg ?? 0);
}

/** Added to `refundReason` when the owner cancels a paid order. */
export const ADMIN_CANCEL_NOTE = "Cancelled by admin";

/** How `refundReason` records a second captured payment. */
export const secondPaymentNote = (paymentId: string) =>
  `Second payment ${paymentId} captured; refund that payment only`;

export const countSecondPayments = (reason: string | null | undefined) =>
  reason?.match(/Second payment \S+ captured/g)?.length ?? 0;

/** Second payments still to be refunded. None once the order is no longer flagged. */
export function secondPaymentsDue(
  order: { refundRequired: boolean; refundReason: string | null },
  refunds: { extraPayment: boolean }[]
) {
  if (!order.refundRequired) return 0;
  return Math.max(0, countSecondPayments(order.refundReason) - refunds.filter((refund) => refund.extraPayment).length);
}

export type FinalizeOutcome = "paid" | "already_paid" | "refund_required" | "duplicate_payment";

/**
 * Records a captured payment. Safe to call any number of times for the same
 * payment (browser verify and webhooks race each other). The caller must have
 * already checked signature, amount and currency.
 */
export async function finalizePaidOrder(
  db: Pick<PrismaClient, "$transaction">,
  orderId: string,
  razorpayOrderId: string,
  paymentId: string,
  clock: () => Date = () => new Date()
) {
  return db.$transaction(async (tx) => {
    const load = async () => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order) throw new Error("Order no longer exists");
      return order;
    };
    const done = (order: Awaited<ReturnType<typeof load>>, outcome: FinalizeOutcome) => ({
      order,
      outcome,
    });

    // Claim the order. Only one caller can move it out of PENDING.
    const claim = await tx.order.updateMany({
      where: { id: orderId, razorpayOrderId, paymentStatus: PaymentStatus.PENDING },
      data: {
        paymentStatus: PaymentStatus.COMPLETED,
        paymentId,
        razorpayPaymentId: paymentId,
        paymentMethod: "RAZORPAY",
      },
    });

    const order = await load();

    if (claim.count !== 1) {
      if (order.razorpayPaymentId === paymentId) {
        const unfulfilled =
          order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REFUNDED;
        return done(order, unfulfilled ? "refund_required" : "already_paid");
      }
      if (!order.razorpayPaymentId || order.razorpayOrderId !== razorpayOrderId) {
        throw new Error(`Order ${order.id} cannot take payment ${paymentId}`);
      }
      // A second captured payment: keep the good order, flag the extra money.
      if (!order.refundReason?.includes(paymentId)) {
        const note = secondPaymentNote(paymentId);
        await tx.order.update({
          where: { id: orderId },
          data: {
            refundRequired: true,
            refundReason: order.refundReason ? `${order.refundReason}. ${note}` : note,
          },
        });
      }
      return done(await load(), "duplicate_payment");
    }

    const wanted = new Map<string, number>();
    for (const item of order.items) {
      wanted.set(item.productId, (wanted.get(item.productId) ?? 0) + Number(item.quantityKg));
    }

    let problem: string | null =
      order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REFUNDED
        ? "Paid after the order was cancelled"
        : null;

    // Check every item before taking any stock. Sorted to avoid deadlocks.
    for (const productId of [...wanted.keys()].sort()) {
      if (problem) break;
      await lockProduct(tx, productId);
      // Read the time after the lock: we may have waited for it.
      const now = clock();
      const holdLive = !!order.holdExpiresAt && order.holdExpiresAt > now;
      const product = await tx.product.findUnique({
        where: { id: productId },
        select: { stockKg: true },
      });
      // A late payment must not take stock now reserved for someone else.
      const reserved = holdLive ? 0 : await heldKg(tx, productId, now, order.id);
      if (!product || Number(product.stockKg) - reserved < wanted.get(productId)!) {
        problem = "Paid but stock was not available";
      }
    }

    if (problem) {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED,
          refundRequired: true,
          refundReason: problem,
          holdExpiresAt: null,
        },
      });
      return done(await load(), "refund_required");
    }

    for (const [productId, quantity] of wanted) {
      await tx.product.update({
        where: { id: productId },
        data: { stockKg: { decrement: quantity } },
      });
    }

    await tx.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.PROCESSING, holdExpiresAt: null },
    });
    return done(await load(), "paid");
  }, TX_OPTIONS);
}
