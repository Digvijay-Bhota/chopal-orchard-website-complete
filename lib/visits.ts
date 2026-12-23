/** Orchard visit requests. `db` and `now` are passed in so tests can use a fake. */

import { randomInt } from "node:crypto";
import { BookingStatus, type Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { indiaDate } from "./dashboard";
import { privateReply } from "./orderProof";
import { TX_OPTIONS } from "./orders";
import { VISITS_PAUSED_MESSAGE, visitsPaused } from "./pause";
import { allow, clientIp } from "./rateLimit";
import { TOUR_MAX_GUESTS, TOUR_PRICE_PER_GUEST, VISIT_SLOT } from "./tour";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The first half of the lock's key, so a day's lock cannot clash with a lock taken for something else. */
const VISIT_LOCK = 1001;

/** A booking number that is already taken is picked again, but not for ever. */
const NUMBER_TRIES = 5;

/**
 * Places still free on the day of `date`. Takes that day's lock and keeps it until the transaction
 * ends, so two requests cannot both see the same free places: write in the same transaction.
 * `excludeId` leaves out a booking that is being brought back.
 */
export async function placesLeft(tx: Prisma.TransactionClient, date: Date, excludeId?: string) {
  const dayNumber = Math.floor(date.getTime() / DAY_MS);
  // $executeRaw, because Prisma cannot read the lock function's empty result.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${VISIT_LOCK}::int4, ${dayNumber}::int4)`;
  // A separate statement, so it sees bookings saved while we waited for the lock.
  const { _sum } = await tx.tourBooking.aggregate({
    _sum: { guestCount: true },
    where: {
      // A whole day, in case an older booking was saved with a time.
      tourDate: { gte: new Date(dayNumber * DAY_MS), lt: new Date((dayNumber + 1) * DAY_MS) },
      status: { not: BookingStatus.CANCELLED },
      ...(excludeId && { id: { not: excludeId } }),
    },
  });
  return Math.max(0, TOUR_MAX_GUESTS - (_sum.guestCount ?? 0));
}

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const requestSchema = z.object({
  guestName: text(2, 100),
  guestEmail: z.string().trim().max(254).pipe(z.email()),
  guestPhone: text(10, 25),
  visitDate: z.string(),
  guestsCount: z.number().int().min(1).max(TOUR_MAX_GUESTS),
  tourSlot: z.literal(VISIT_SLOT).default(VISIT_SLOT),
  specialNotes: z.string().trim().max(1000).nullish(),
});

const MESSAGES: Record<string, string> = {
  guestName: "Enter your name, up to 100 characters.",
  guestEmail: "Enter a valid email address.",
  guestPhone: "Enter a valid phone number.",
  visitDate: "Choose a valid visit date.",
  guestsCount: `Choose from 1 to ${TOUR_MAX_GUESTS} guests.`,
  tourSlot: "That visit time is not offered.",
  specialNotes: "Keep the note under 1,000 characters.",
};

/** The UTC midnight a calendar date is stored as, or null if it is not a real YYYY-MM-DD date. */
export function visitDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(`${value}T00:00:00Z`);
  // Writing it back catches days like 30 February, which would roll into March.
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value) ? day : null;
}

/** Takes only the fields a visitor may set. Returns a message if one is not usable. */
function readRequest(body: unknown, now: Date) {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return MESSAGES[String(parsed.error.issues[0].path[0])] ?? "The request could not be read.";
  const { visitDate, ...rest } = parsed.data;
  const tourDate = visitDay(visitDate);
  if (!tourDate) return MESSAGES.visitDate;
  if (visitDate < indiaDate(now)) return "That date has passed. Please choose today or a later date.";
  return { ...rest, tourDate };
}

function fullMessage(left: number) {
  if (left === 0) return "That day is full. Please choose another date.";
  const places = left === 1 ? "place is" : "places are";
  return `Only ${left} ${places} left on that day. Choose fewer guests or another date.`;
}

/** Saves the booking if the day has room. */
async function saveVisit(db: Pick<PrismaClient, "$transaction">, visit: Exclude<ReturnType<typeof readRequest>, string>) {
  const { guestName, guestEmail, guestPhone, guestsCount, tourDate, tourSlot, specialNotes } = visit;
  for (let attempt = 1; ; attempt++) {
    const bookingNumber = `CHP-TOUR-${randomInt(100_000, 1_000_000)}`;
    try {
      return await db.$transaction(async (tx) => {
        const left = await placesLeft(tx, tourDate);
        if (guestsCount > left) return { full: fullMessage(left) };
        const { id } = await tx.tourBooking.create({
          data: {
            bookingNumber,
            guestName,
            guestEmail,
            guestPhone,
            tourDate,
            guestCount: guestsCount,
            tourSlot,
            amount: guestsCount * TOUR_PRICE_PER_GUEST,
            specialRequests: specialNotes || null,
          },
          select: { id: true },
        });
        return { id, bookingNumber };
      }, TX_OPTIONS);
    } catch (error) {
      // The only unique value that can clash is the number. The whole transaction has to start again.
      if ((error as { code?: string })?.code !== "P2002" || attempt >= NUMBER_TRIES) throw error;
    }
  }
}

/** `onSaved` gets the id of a saved booking, so the route can tell the owner. */
export async function submitVisit(
  db: Pick<PrismaClient, "$transaction">,
  request: Request,
  now = new Date(),
  onSaved: (id: string) => void = () => {}
) {
  // Before anything else: nothing is counted, read or saved while paused.
  if (visitsPaused()) return privateReply({ error: VISITS_PAUSED_MESSAGE }, 503);
  if (!(await allow(`booking:${clientIp(request)}`, 5, 10 * 60))) {
    return privateReply({ error: "Too many requests. Please wait a few minutes and try again." }, 429);
  }

  const visit = readRequest(await request.json().catch(() => null), now);
  if (typeof visit === "string") return privateReply({ error: visit }, 400);

  try {
    const saved = await saveVisit(db, visit);
    if ("full" in saved) return privateReply({ error: saved.full }, 409);
    onSaved(saved.id);
    return privateReply({ bookingNumber: saved.bookingNumber }, 201);
  } catch (error) {
    // Only the kind of error: a database message can repeat the visitor's details.
    const { name, code } = (error ?? {}) as { name?: string; code?: string };
    console.error("[BOOKING_ERROR]", name, code);
    return privateReply({ error: "Could not send your request. Please try again." }, 500);
  }
}
