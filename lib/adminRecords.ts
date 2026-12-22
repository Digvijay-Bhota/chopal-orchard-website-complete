import { BookingStatus, InquiryStatus, type Prisma, type PrismaClient } from "@prisma/client";
import { indiaDate } from "./dashboard";
import { PAGE_SIZE, parsePage, SearchError } from "./orderSearch";
import { TX_OPTIONS } from "./orders";
import { nextBookingStatuses, TOUR_MAX_GUESTS } from "./tour";
import { placesLeft } from "./visits";

/** Lists and status changes for tour bookings and wholesale enquiries. */

/** A change that was refused, with the HTTP status to answer with. */
export class ChangeError extends Error {
  constructor(message: string, readonly status: number, readonly field?: string) {
    super(message);
  }
}

function oneOf<T extends string>(allowed: Record<string, T>, value: unknown): T {
  if (Object.values(allowed).includes(value as T)) return value as T;
  throw new SearchError("Unknown status.");
}

export function parseBookingSearch(params: URLSearchParams) {
  const status = params.get("status") ? oneOf(BookingStatus, params.get("status")) : null;
  const when = params.get("when") || null;
  if (when && when !== "upcoming" && when !== "past") throw new SearchError("Unknown date filter.");
  return { status, when, page: parsePage(params) };
}

export function parseEnquirySearch(params: URLSearchParams) {
  const status = params.get("status") ? oneOf(InquiryStatus, params.get("status")) : null;
  return { status, page: parsePage(params) };
}

const paging = (page: number) => ({ skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });

const bookingSelect = {
  id: true,
  bookingNumber: true,
  guestName: true,
  guestEmail: true,
  guestPhone: true,
  guestCount: true,
  tourDate: true,
  tourSlot: true,
  tourType: true,
  dietaryRestrictions: true,
  specialRequests: true,
  amount: true,
  paymentStatus: true,
  status: true,
  createdAt: true,
} satisfies Prisma.TourBookingSelect;

export async function loadBookingPage(
  db: Pick<PrismaClient, "tourBooking">,
  { status, when, page }: ReturnType<typeof parseBookingSearch>,
  now: Date
) {
  // Tour dates are stored as UTC midnight of the calendar day.
  const today = new Date(`${indiaDate(now)}T00:00:00Z`);
  const where: Prisma.TourBookingWhereInput = {
    ...(status && { status }),
    ...(when && { tourDate: when === "upcoming" ? { gte: today } : { lt: today } }),
  };
  const direction = when === "upcoming" ? "asc" : "desc";
  const [total, items] = await Promise.all([
    db.tourBooking.count({ where }),
    db.tourBooking.findMany({
      where,
      orderBy: [{ tourDate: direction }, { id: direction }],
      ...paging(page),
      select: bookingSelect,
    }),
  ]);
  return { items, total, page, pageSize: PAGE_SIZE };
}

const enquirySelect = {
  id: true,
  inquiryNumber: true,
  companyName: true,
  contactName: true,
  email: true,
  phone: true,
  designation: true,
  businessType: true,
  annualVolumeKg: true,
  targetPrice: true,
  varieties: true,
  deliveryCity: true,
  deliveryState: true,
  deliveryPincode: true,
  packagingType: true,
  deliveryFrequency: true,
  startDate: true,
  contractMonths: true,
  specialRequirements: true,
  status: true,
  createdAt: true,
} satisfies Prisma.B2BInquirySelect;

export async function loadEnquiryPage(
  db: Pick<PrismaClient, "b2BInquiry">,
  { status, page }: ReturnType<typeof parseEnquirySearch>
) {
  const where: Prisma.B2BInquiryWhereInput = status ? { status } : {};
  const [total, items] = await Promise.all([
    db.b2BInquiry.count({ where }),
    db.b2BInquiry.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...paging(page),
      select: enquirySelect,
    }),
  ]);
  return { items, total, page, pageSize: PAGE_SIZE };
}

/** `from` is the status the admin was looking at. */
function readChange<T extends string>(statuses: Record<string, T>, body: unknown) {
  const { status, from } = (body ?? {}) as { status?: unknown; from?: unknown };
  return { status: oneOf(statuses, status), from: oneOf(statuses, from) };
}

async function checkChanged(count: number, find: () => Promise<unknown>) {
  if (count > 0) return;
  if (!(await find())) throw new ChangeError("Not found.", 404);
  throw new ChangeError("This just changed. Refresh and try again.", 409);
}

const notAllowed = () => new SearchError("That status change is not allowed.");

export async function changeBookingStatus(
  db: Pick<PrismaClient, "tourBooking" | "$transaction">,
  id: string,
  body: unknown
) {
  const { status, from } = readChange(BookingStatus, body);
  if (!nextBookingStatuses(from).includes(status)) throw notAllowed();

  const change = async (tx: Pick<PrismaClient, "tourBooking">) => {
    const { count } = await tx.tourBooking.updateMany({ where: { id, status: from }, data: { status } });
    await checkChanged(count, () => tx.tourBooking.findUnique({ where: { id }, select: { id: true } }));
  };

  // A cancelled booking gave up its places, so bringing it back has to find room again.
  if (from !== BookingStatus.CANCELLED) await change(db);
  else {
    await db.$transaction(async (tx) => {
      const booking = await tx.tourBooking.findUnique({ where: { id }, select: { tourDate: true, guestCount: true } });
      if (!booking) throw new ChangeError("Not found.", 404);
      const left = await placesLeft(tx, booking.tourDate, id);
      if (booking.guestCount > left) {
        throw new ChangeError(
          `Cannot reopen: this booking is for ${booking.guestCount} and that day has ${left} of ${TOUR_MAX_GUESTS} places left.`,
          409
        );
      }
      await change(tx);
    }, TX_OPTIONS);
  }
  return { id, status };
}

export async function changeEnquiryStatus(db: Pick<PrismaClient, "b2BInquiry">, id: string, body: unknown) {
  const { status, from } = readChange(InquiryStatus, body);
  if (status === from) throw notAllowed();
  const { count } = await db.b2BInquiry.updateMany({ where: { id, status: from }, data: { status } });
  await checkChanged(count, () => db.b2BInquiry.findUnique({ where: { id }, select: { id: true } }));
  return { id, status };
}
