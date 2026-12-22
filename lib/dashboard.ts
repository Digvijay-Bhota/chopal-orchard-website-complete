import {
  BookingStatus,
  InquiryStatus,
  OrderStatus,
  PaymentStatus,
  type PrismaClient,
} from "@prisma/client";

/** The default largest single order, so less than this cannot fill one. */
export const LOW_STOCK_KG = 50;

const DAY_MS = 24 * 60 * 60 * 1000;
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export const indiaDate = (at: Date) => new Date(at.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);

/** Paid orders that have not left yet. */
export const TO_SHIP = {
  paymentStatus: PaymentStatus.COMPLETED,
  status: { in: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.PACKED] },
};

const orderRow = {
  id: true,
  orderNumber: true,
  guestName: true,
  shippingName: true,
  total: true,
  status: true,
  createdAt: true,
} as const;

function toRow(order: {
  id: string;
  orderNumber: string;
  guestName: string | null;
  shippingName: string;
  total: unknown;
  status: string;
  createdAt: Date;
}) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    name: order.guestName || order.shippingName,
    total: Number(order.total),
    status: order.status,
    createdAt: order.createdAt.toISOString(),
  };
}

/** Everything the admin dashboard shows. Days are India days. */
export async function loadDashboard(
  db: Pick<PrismaClient, "order" | "product" | "b2BInquiry" | "tourBooking">,
  now: Date
) {
  // Midnight UTC of today's India date, used to count calendar days.
  const today = Date.parse(indiaDate(now));
  const dates = Array.from({ length: 30 }, (_, i) => new Date(today - (29 - i) * DAY_MS).toISOString().slice(0, 10));

  const toRefund = { refundRequired: true };
  const oldest = { orderBy: { createdAt: "asc" as const }, take: 5 };

  const [
    paid,
    groups,
    toShipRows,
    refundRows,
    lowStock,
    recent,
    newEnquiries,
    upcomingTours,
  ] = await Promise.all([
    // There is no "paid at" column. Unpaid orders expire quickly, so the order date is close.
    db.order.findMany({
      where: {
        paymentStatus: PaymentStatus.COMPLETED,
        status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
        createdAt: {
          gte: new Date(today - 29 * DAY_MS - INDIA_OFFSET_MS),
          lt: new Date(today + DAY_MS - INDIA_OFFSET_MS),
        },
      },
      select: { total: true, createdAt: true },
    }),
    // One pass over the orders gives every count below.
    db.order.groupBy({ by: ["status", "paymentStatus", "refundRequired"], _count: { _all: true } }),
    db.order.findMany({ where: TO_SHIP, ...oldest, select: orderRow }),
    db.order.findMany({ where: toRefund, ...oldest, select: { ...orderRow, refundReason: true } }),
    db.product.findMany({
      where: { isAvailable: true, stockKg: { lt: LOW_STOCK_KG } },
      orderBy: { stockKg: "asc" },
      select: { id: true, name: true, stockKg: true },
    }),
    db.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { ...orderRow, paymentStatus: true },
    }),
    db.b2BInquiry.count({ where: { status: InquiryStatus.NEW } }),
    // Tour dates are stored as UTC midnight of the calendar day.
    db.tourBooking.count({ where: { status: BookingStatus.CONFIRMED, tourDate: { gte: new Date(today) } } }),
  ]);

  const countOrders = (matches: (group: (typeof groups)[number]) => boolean) =>
    groups.filter(matches).reduce((sum, group) => sum + group._count._all, 0);

  // Money is added up in paise, so there is no decimal drift.
  const totals = new Map(dates.map((date) => [date, { paise: 0, orders: 0 }]));
  for (const order of paid) {
    const day = totals.get(indiaDate(order.createdAt));
    if (!day) continue;
    day.paise += Math.round(Number(order.total) * 100);
    day.orders += 1;
  }
  const days = dates.map((date) => ({ date, ...totals.get(date)! }));
  const period = (length: number) => {
    const last = days.slice(-length);
    return {
      revenue: last.reduce((sum, day) => sum + day.paise, 0) / 100,
      orders: last.reduce((sum, day) => sum + day.orders, 0),
    };
  };

  return {
    revenue: { today: period(1), week: period(7), month: period(30) },
    days: days.map(({ date, paise, orders }) => ({ date, revenue: paise / 100, orders })),
    statuses: Object.values(OrderStatus).map((status) => ({
      status,
      count: countOrders((group) => group.status === status),
    })),
    toShip: {
      count: countOrders(
        ({ status, paymentStatus }) =>
          paymentStatus === TO_SHIP.paymentStatus && TO_SHIP.status.in.some((unsent) => unsent === status)
      ),
      orders: toShipRows.map(toRow),
    },
    refunds: {
      count: countOrders((group) => group.refundRequired),
      orders: refundRows.map((order) => ({ ...toRow(order), reason: order.refundReason })),
    },
    newEnquiries,
    upcomingTours,
    lowStockKg: LOW_STOCK_KG,
    lowStock: lowStock.map((product) => ({ id: product.id, name: product.name, stockKg: Number(product.stockKg) })),
    recent: recent.map((order) => ({ ...toRow(order), paymentStatus: order.paymentStatus })),
  };
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
