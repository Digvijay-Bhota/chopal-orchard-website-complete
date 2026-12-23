import { OrderStatus, type Prisma, type PrismaClient } from "@prisma/client";
import { indiaDate, TO_SHIP } from "./dashboard";
import { secondPaymentsDue } from "./orders";
import { readRefunds, type Refund } from "./refunds";

export const PAGE_SIZE = 20;
export const EXPORT_LIMIT = 5000;
export const PHONE_MATCH_LIMIT = 5000;

/** A problem with the search that the admin can fix. */
export class SearchError extends Error {}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight in India at the start of a "YYYY-MM-DD" day. */
function dayStart(value: string, name: string) {
  const start = new Date(`${value}T00:00:00+05:30`);
  // Round trip, because dates such as 31 February would otherwise roll over.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(start.getTime()) || indiaDate(start) !== value) {
    throw new SearchError(`The "${name}" date is not a real date.`);
  }
  return start;
}

function statusFilter(status: string): Prisma.OrderWhereInput | null {
  if (!status) return null;
  if (status === "to-ship") return TO_SHIP;
  if (status === "refund") return { refundRequired: true };
  if (Object.values(OrderStatus).includes(status as OrderStatus)) return { status: status as OrderStatus };
  throw new SearchError("Unknown status.");
}

export function parsePage(params: URLSearchParams) {
  const page = (params.get("page") ?? "").trim() || "1";
  if (!/^[1-9]\d{0,5}$/.test(page)) throw new SearchError("Unknown page.");
  return Number(page);
}

/** Checks the search and filters of the order list. */
export function parseOrderSearch(params: URLSearchParams) {
  const get = (name: string) => (params.get(name) ?? "").trim();
  const q = get("q").slice(0, 100).trim();
  const status = statusFilter(get("status"));

  const from = get("from") ? dayStart(get("from"), "from") : null;
  const to = get("to") ? dayStart(get("to"), "to") : null;
  if (from && to && from > to) throw new SearchError('The "from" date is after the "to" date.');
  const createdAt =
    from || to ? { ...(from && { gte: from }), ...(to && { lt: new Date(to.getTime() + DAY_MS) }) } : null;

  return { q, status, createdAt, page: parsePage(params) };
}

export type OrderSearch = ReturnType<typeof parseOrderSearch>;

/** Reads the search from a JSON body. It may hold a phone number, and URLs end up in logs and history. */
export async function readOrderSearch(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.values(body).some((value) => typeof value !== "string")) {
    throw new SearchError("The search could not be read.");
  }
  return parseOrderSearch(new URLSearchParams(body as Record<string, string>));
}

/** Phones are stored as typed, so compare digits with digits. */
async function idsByPhone(db: Pick<PrismaClient, "$queryRaw">, q: string) {
  if (!/^[\d\s()+.-]+$/.test(q)) return [];
  const digits = q.replace(/\D/g, "");
  if (digits.length < 4) return [];
  // The last 10 digits, so +91 or a leading 0 does not matter.
  const like = `%${digits.slice(-10)}%`;
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM orders
    WHERE regexp_replace("shippingPhone", '[^0-9]', '', 'g') LIKE ${like}
       OR regexp_replace("guestPhone", '[^0-9]', '', 'g') LIKE ${like}
    LIMIT ${PHONE_MATCH_LIMIT + 1}`;
  if (rows.length > PHONE_MATCH_LIMIT) throw new SearchError("Too many phone numbers match. Type more digits.");
  return rows.map((row) => row.id);
}

export async function orderWhere(
  db: Pick<PrismaClient, "$queryRaw">,
  { q, status, createdAt }: OrderSearch
): Promise<Prisma.OrderWhereInput> {
  const filters: Prisma.OrderWhereInput[] = [];
  if (status) filters.push(status);
  if (createdAt) filters.push({ createdAt });
  if (q) {
    const contains = { contains: q, mode: "insensitive" as const };
    const ids = await idsByPhone(db, q);
    filters.push({
      OR: [
        { orderNumber: contains },
        { guestName: contains },
        { shippingName: contains },
        { guestPhone: contains },
        { shippingPhone: contains },
        ...(ids.length ? [{ id: { in: ids } }] : []),
      ],
    });
  }
  return { AND: filters };
}

const newestFirst: Prisma.OrderOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];

/** Only what the admin orders screen shows. */
const listSelect = {
  id: true,
  orderNumber: true,
  status: true,
  paymentStatus: true,
  refundRequired: true,
  refundReason: true,
  paymentId: true,
  paymentMethod: true,
  subtotal: true,
  shippingCost: true,
  tax: true,
  total: true,
  guestName: true,
  guestEmail: true,
  guestPhone: true,
  shippingName: true,
  shippingAddress: true,
  shippingCity: true,
  shippingState: true,
  shippingPincode: true,
  shippingPhone: true,
  deliveryDate: true,
  trackingNumber: true,
  trackingUrl: true,
  notes: true,
  createdAt: true,
  user: { select: { firstName: true, lastName: true, email: true } },
  items: {
    select: {
      id: true,
      batchCode: true,
      quantityKg: true,
      unitPrice: true,
      totalPrice: true,
      product: { select: { name: true } },
    },
  },
} satisfies Prisma.OrderSelect;

type Db = Pick<PrismaClient, "$queryRaw" | "order" | "orderRefund">;

/** Each order with its recorded refunds, read apart so that orders load without that table. */
async function withRefunds<T extends { id: string }>(db: Db, orders: T[]) {
  const refunds = orders.length ? await readRefunds(db, { orderId: { in: orders.map((order) => order.id) } }) : [];
  const byOrder = new Map<string, Refund[]>();
  for (const refund of refunds) byOrder.set(refund.orderId, [...(byOrder.get(refund.orderId) ?? []), refund]);
  return orders.map((order) => ({ ...order, refunds: byOrder.get(order.id) ?? [] }));
}

export async function loadOrderPage(db: Db, search: OrderSearch) {
  const where = await orderWhere(db, search);
  const [total, orders] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: newestFirst,
      skip: (search.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
  ]);
  const items = (await withRefunds(db, orders)).map((order) => ({
    ...order,
    secondPaymentDue: secondPaymentsDue(order, order.refunds),
  }));
  return { orders: items, total, page: search.page, pageSize: PAGE_SIZE };
}

const exportSelect = {
  id: true,
  orderNumber: true,
  createdAt: true,
  guestName: true,
  guestEmail: true,
  guestPhone: true,
  shippingName: true,
  shippingAddress: true,
  shippingCity: true,
  shippingState: true,
  shippingPincode: true,
  shippingPhone: true,
  total: true,
  paymentStatus: true,
  status: true,
  refundRequired: true,
  trackingNumber: true,
  user: { select: { email: true } },
  items: { select: { quantityKg: true, product: { select: { name: true } } } },
} satisfies Prisma.OrderSelect;

/** Every matching order. Refuses rather than leave some out. */
export async function loadOrderExport(db: Db, search: OrderSearch) {
  const orders = await db.order.findMany({
    where: await orderWhere(db, search),
    orderBy: newestFirst,
    take: EXPORT_LIMIT + 1,
    select: exportSelect,
  });
  if (orders.length > EXPORT_LIMIT) {
    throw new SearchError(`More than ${EXPORT_LIMIT} orders match. Choose a shorter date range and export again.`);
  }
  return withRefunds(db, orders);
}
