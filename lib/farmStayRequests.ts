/** Farm stay requests, on the server. `db` and `now` are passed in so tests can use a fake. */

import { randomInt } from "node:crypto";
import { FarmStayStatus, FarmStayType, type Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { indiaDate } from "./dashboard";
import {
  guestLimits,
  HALL_PLACES,
  isSeasonNight,
  MAX_NIGHTS,
  ROOM_MAX_GUESTS,
  ROOM_MIN_GUESTS,
  ROOMS,
} from "./farmStay";
import { calendarDate } from "./format";
import { privateReply } from "./orderProof";
import { TX_OPTIONS } from "./orders";
import { farmStayOpen, STAY_CLOSED_MESSAGE } from "./pause";
import { allow, clientIp } from "./rateLimit";
import { isMissingTable } from "./refunds";
import { visitDay } from "./visits";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The first half of the lock's key: visits use 1001 and refund references 1002. */
const STAY_LOCK = 1003;

/** A request number that is already taken is picked again, but not for ever. */
const NUMBER_TRIES = 5;

/** These hold their room or hall places. A declined or cancelled request does not. */
const HOLDING = [FarmStayStatus.REQUESTED, FarmStayStatus.CONFIRMED];

type Stay = { stayType: FarmStayType; guestCount: number; checkIn: Date; checkOut: Date };

/**
 * The first night that cannot take `stay`, with the hall places left that night, or null if every
 * night can. Takes the one lock for all farm stays and keeps it until the transaction ends, so two
 * requests cannot both see the same free place: write in the same transaction.
 * `excludeId` leaves out a request that is being brought back.
 */
export async function fullNight(tx: Prisma.TransactionClient, stay: Stay, excludeId?: string) {
  // $executeRaw, because Prisma cannot read the lock function's empty result.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${STAY_LOCK}::int4, ${0}::int4)`;
  // A separate statement, so it sees requests saved while we waited for the lock.
  const held = await tx.farmStayRequest.findMany({
    where: {
      status: { in: HOLDING },
      // Sharing a night: a stay can start on the day another ends.
      checkIn: { lt: stay.checkOut },
      checkOut: { gt: stay.checkIn },
      ...(excludeId && { id: { not: excludeId } }),
    },
    select: { stayType: true, guestCount: true, checkIn: true, checkOut: true },
  });

  for (let at = stay.checkIn.getTime(); at < stay.checkOut.getTime(); at += DAY_MS) {
    const there = held.filter(
      (other) => other.stayType === stay.stayType && other.checkIn.getTime() <= at && other.checkOut.getTime() > at
    );
    if (stay.stayType === FarmStayType.ROOM) {
      if (there.length >= ROOMS) return { night: new Date(at), left: 0 };
    } else {
      const left = Math.max(0, HALL_PLACES - there.reduce((sum, other) => sum + other.guestCount, 0));
      if (stay.guestCount > left) return { night: new Date(at), left };
    }
  }
  return null;
}

function fullMessage(stayType: FarmStayType, { night, left }: { night: Date; left: number }) {
  const date = calendarDate(night.toISOString());
  if (stayType === FarmStayType.ROOM) return `Both rooms are taken for the night of ${date}. Please choose other dates.`;
  if (left === 0) return `The hall is full for the night of ${date}. Please choose other dates.`;
  const places = left === 1 ? "place is" : "places are";
  return `Only ${left} ${places} left in the hall for the night of ${date}. Choose fewer people or other dates.`;
}

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const requestSchema = z.object({
  guestName: text(2, 100),
  guestEmail: z.string().trim().max(254).pipe(z.email()),
  guestPhone: text(10, 25),
  stayType: z.enum(FarmStayType),
  guestCount: z.number().int(),
  checkIn: z.string(),
  nights: z.number().int().min(1).max(MAX_NIGHTS),
  mealsWanted: z.boolean().default(false),
  specialRequests: z.string().trim().max(1000).nullish(),
});

const MESSAGES: Record<string, string> = {
  guestName: "Enter your name, up to 100 characters.",
  guestEmail: "Enter a valid email address.",
  guestPhone: "Enter a valid phone number.",
  stayType: "Choose a private room or a bed in the hall.",
  guestCount: "Enter how many people, as a whole number.",
  checkIn: "Choose a valid check-in date.",
  nights: `Choose from 1 to ${MAX_NIGHTS} nights.`,
  mealsWanted: "Say whether you want meals.",
  specialRequests: "Keep the note under 1,000 characters.",
};

const GUESTS_MESSAGES: Record<FarmStayType, string> = {
  ROOM: `A private room is for ${ROOM_MIN_GUESTS} to ${ROOM_MAX_GUESTS} people.`,
  HALL: `Choose from 1 to ${HALL_PLACES} people for the hall.`,
};

/** Takes only the fields a visitor may set. Returns a message if one is not usable. */
function readRequest(body: unknown, now: Date) {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return MESSAGES[String(parsed.error.issues[0].path[0])] ?? "The request could not be read.";
  const { checkIn, nights, specialRequests, ...rest } = parsed.data;

  const { min, max } = guestLimits(rest.stayType);
  if (rest.guestCount < min || rest.guestCount > max) return GUESTS_MESSAGES[rest.stayType];

  const first = visitDay(checkIn);
  if (!first) return MESSAGES.checkIn;
  const today = indiaDate(now);
  if (checkIn < today) return "That date has passed. Please choose today or a later date.";
  // The same day next year.
  if (checkIn > `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`) return "Choose a date within a year from today.";
  for (let night = 0; night < nights; night++) {
    if (!isSeasonNight(new Date(first.getTime() + night * DAY_MS).toISOString().slice(0, 10))) {
      return "Stays are only for nights from 1 September to 30 November.";
    }
  }

  return {
    ...rest,
    checkIn: first,
    checkOut: new Date(first.getTime() + nights * DAY_MS),
    specialRequests: specialRequests || null,
  };
}

/** Saves the request if every night has room. */
async function saveStay(db: Pick<PrismaClient, "$transaction">, stay: Exclude<ReturnType<typeof readRequest>, string>) {
  const { guestName, guestEmail, guestPhone, stayType, guestCount, checkIn, checkOut, mealsWanted, specialRequests } = stay;
  for (let attempt = 1; ; attempt++) {
    const requestNumber = `CHP-STAY-${randomInt(100_000, 1_000_000)}`;
    try {
      return await db.$transaction(async (tx) => {
        const full = await fullNight(tx, stay);
        if (full) return { full: fullMessage(stay.stayType, full) };
        const { id } = await tx.farmStayRequest.create({
          data: {
            requestNumber,
            guestName,
            guestEmail,
            guestPhone,
            stayType,
            guestCount,
            checkIn,
            checkOut,
            mealsWanted,
            specialRequests,
          },
          select: { id: true },
        });
        return { id, requestNumber };
      }, TX_OPTIONS);
    } catch (error) {
      // The only unique value that can clash is the number. The whole transaction has to start again.
      if ((error as { code?: string })?.code !== "P2002" || attempt >= NUMBER_TRIES) throw error;
    }
  }
}

/** `onSaved` gets the id of a saved request, so the route can tell the owner. */
export async function submitFarmStay(
  db: Pick<PrismaClient, "$transaction">,
  request: Request,
  now = new Date(),
  onSaved: (id: string) => void = () => {}
) {
  // Before anything else: nothing is counted, read or saved while closed.
  if (!farmStayOpen()) return privateReply({ error: STAY_CLOSED_MESSAGE }, 503);
  if (!(await allow(`farm-stay:${clientIp(request)}`, 5, 10 * 60))) {
    return privateReply({ error: "Too many requests. Please wait a few minutes and try again." }, 429);
  }

  const stay = readRequest(await request.json().catch(() => null), now);
  if (typeof stay === "string") return privateReply({ error: stay }, 400);

  try {
    const saved = await saveStay(db, stay);
    if ("full" in saved) return privateReply({ error: saved.full }, 409);
    onSaved(saved.id);
    return privateReply({ requestNumber: saved.requestNumber }, 201);
  } catch (error) {
    // Only the kind of error: a database message can repeat the visitor's details.
    const { name, code } = (error ?? {}) as { name?: string; code?: string };
    console.error("[FARM_STAY_ERROR]", name, code);
    // Open, but prisma/sql/004_farm_stay_requests.sql is not applied yet.
    if (isMissingTable(error)) return privateReply({ error: STAY_CLOSED_MESSAGE }, 503);
    return privateReply({ error: "Could not send your request. Please try again." }, 500);
  }
}
