/** Reading recorded refunds. `db` is passed in so tests can use a fake. */

import type { Prisma, PrismaClient } from "@prisma/client";

/** A table added by a later file in prisma/sql, such as order_refunds, may not be there yet. */
export const isMissingTable = (error: unknown) => (error as { code?: string } | null)?.code === "P2021";

export const toPaise = (amount: unknown) => Math.round(Number(amount) * 100);

export const refundSelect = {
  id: true,
  orderId: true,
  reference: true,
  amount: true,
  extraPayment: true,
  createdAt: true,
} satisfies Prisma.OrderRefundSelect;

/**
 * The matching refunds, oldest first, or none if the table is not there yet.
 * Not for use inside a transaction: a failed query would spoil the rest of it.
 */
export async function readRefunds(db: Pick<PrismaClient, "orderRefund">, where: Prisma.OrderRefundWhereInput) {
  try {
    return await db.orderRefund.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: refundSelect,
    });
  } catch (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
}

export type Refund = Awaited<ReturnType<typeof readRefunds>>[number];

/** What has been paid back out of each order's total. A second payment's refund is not part of it. */
export function refundedPaise(refunds: { orderId: string; amount: unknown; extraPayment: boolean }[]) {
  const sums = new Map<string, number>();
  for (const { orderId, amount, extraPayment } of refunds) {
    if (!extraPayment) sums.set(orderId, (sums.get(orderId) ?? 0) + toPaise(amount));
  }
  return sums;
}
