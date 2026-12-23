import {
  BookingStatus,
  FarmStayStatus,
  InquiryStatus,
  OrderStatus,
  PaymentStatus,
  type PrismaClient,
} from "@prisma/client";
import { BOX_SIZES_KG } from "./boxes";
import { PERIODS, type Period } from "./dashboardChart";
import { problemEmails } from "./emailProblems";
import { isMissingTable, readRefunds, refundedPaise, toPaise } from "./refunds";

/** The default largest single order, so less than this cannot fill one. */
export const LOW_STOCK_KG = 50;

const TOP_PRODUCTS = 5;
const HISTORY_DAYS = Math.max(...PERIODS);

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

type SoldItem = { productId: string; quantityKg: unknown; totalPrice: unknown; product: { name: string } };

/** The best sellers by item value, which leaves out shipping. */
function topProducts(items: SoldItem[]) {
  const sold = new Map<string, { id: string; name: string; grams: number; paise: number }>();
  for (const item of items) {
    const row = sold.get(item.productId) ?? { id: item.productId, name: item.product.name, grams: 0, paise: 0 };
    row.grams += Math.round(Number(item.quantityKg) * 1000);
    row.paise += Math.round(Number(item.totalPrice) * 100);
    sold.set(item.productId, row);
  }
  const ranked = [...sold.values()].sort(
    (a, b) => b.paise - a.paise || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  );
  return {
    products: ranked
      .slice(0, TOP_PRODUCTS)
      .map(({ id, name, grams, paise }) => ({ id, name, kg: grams / 1000, revenue: paise / 100 })),
    otherProducts: Math.max(0, ranked.length - TOP_PRODUCTS),
  };
}

/** 0 until prisma/sql/004_farm_stay_requests.sql is applied. */
async function countNewStays(db: Pick<PrismaClient, "farmStayRequest">) {
  try {
    return await db.farmStayRequest.count({ where: { status: FarmStayStatus.REQUESTED } });
  } catch (error) {
    if (isMissingTable(error)) return 0;
    throw error;
  }
}

/** Everything the admin dashboard shows. Days are India days. */
export async function loadDashboard(
  db: Pick<
    PrismaClient,
    "order" | "orderRefund" | "product" | "b2BInquiry" | "tourBooking" | "farmStayRequest" | "notificationLog"
  >,
  now: Date
) {
  // Midnight UTC of today's India date, used to count calendar days.
  const today = Date.parse(indiaDate(now));
  const dates = Array.from({ length: HISTORY_DAYS }, (_, i) =>
    new Date(today - (HISTORY_DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10)
  );

  // There is no "paid at" column. Unpaid orders expire quickly, so the order date is close.
  const sales = {
    paymentStatus: PaymentStatus.COMPLETED,
    status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
    createdAt: {
      gte: new Date(today - (HISTORY_DAYS - 1) * DAY_MS - INDIA_OFFSET_MS),
      lt: new Date(today + DAY_MS - INDIA_OFFSET_MS),
    },
  };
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
    failedEmails,
    partRefunds,
    newStays,
  ] = await Promise.all([
    db.order.findMany({
      where: sales,
      select: {
        id: true,
        total: true,
        createdAt: true,
        items: { select: { productId: true, quantityKg: true, totalPrice: true, product: { select: { name: true } } } },
      },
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
    db.notificationLog.count({ where: problemEmails(now) }),
    readRefunds(db, { extraPayment: false, order: sales }),
    countNewStays(db),
  ]);
  const refunded = refundedPaise(partRefunds);

  const countOrders = (matches: (group: (typeof groups)[number]) => boolean) =>
    groups.filter(matches).reduce((sum, group) => sum + group._count._all, 0);

  // Money is added up in paise, so there is no decimal drift.
  const totals = new Map(dates.map((date) => [date, { paise: 0, orders: 0 }]));
  for (const order of paid) {
    const day = totals.get(indiaDate(order.createdAt));
    if (!day) continue;
    day.paise += toPaise(order.total) - (refunded.get(order.id) ?? 0);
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

  const top = (length: Period) => {
    const first = dates[dates.length - length];
    return topProducts(paid.filter((order) => indiaDate(order.createdAt) >= first).flatMap((order) => order.items));
  };

  return {
    updatedAt: now.toISOString(),
    revenue: { today: period(1), 7: period(7), 30: period(30), 90: period(90) },
    topProducts: { 7: top(7), 30: top(30), 90: top(90) },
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
    newStays,
    failedEmails,
    lowStockKg: LOW_STOCK_KG,
    lowStock: lowStock.map((product) => ({
      id: product.id,
      name: product.name,
      stockKg: Number(product.stockKg),
      // The shop shows "Sold out" when the smallest box cannot be filled.
      soldOut: Number(product.stockKg) < Math.min(...BOX_SIZES_KG),
    })),
    recent: recent.map((order) => ({ ...toRow(order), paymentStatus: order.paymentStatus })),
  };
}

export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
