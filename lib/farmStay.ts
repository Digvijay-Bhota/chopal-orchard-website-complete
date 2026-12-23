/** Farm stay facts shared by the home page, the request API and admin. Safe for the browser. */

export const ROOMS = 2;
export const ROOM_MIN_GUESTS = 2;
export const ROOM_MAX_GUESTS = 3;
export const HALL_PLACES = 10;
export const MAX_NIGHTS = 3;

/** The first and last night of the season, as "MM-DD": 1 September to 30 November. */
const FIRST_NIGHT = "09-01";
const LAST_NIGHT = "11-30";

/** Ranges, so no total is worked out: the price is agreed when the stay is confirmed. */
export const STAY_PRICES = {
  room: "₹1,000 to ₹1,200 a night",
  hall: "₹500 per person",
  meals: "₹300 to ₹350 per person",
};

export type StayType = "ROOM" | "HALL";

export const STAY_TYPES: Record<StayType, string> = { ROOM: "Private room", HALL: "Bed in the hall" };

export const guestLimits = (stayType: StayType) =>
  stayType === "ROOM" ? { min: ROOM_MIN_GUESTS, max: ROOM_MAX_GUESTS } : { min: 1, max: HALL_PLACES };

/** `date` is YYYY-MM-DD: the evening the night starts. */
export function isSeasonNight(date: string) {
  const monthDay = date.slice(5);
  return monthDay >= FIRST_NIGHT && monthDay <= LAST_NIGHT;
}

/** The earliest check-in date the form offers: today, or the first night of the next season. */
export function earliestCheckIn(today: string) {
  if (isSeasonNight(today)) return today;
  const year = Number(today.slice(0, 4)) + (today.slice(5) > LAST_NIGHT ? 1 : 0);
  return `${year}-${FIRST_NIGHT}`;
}

export const nightsBetween = (checkIn: Date | string, checkOut: Date | string) =>
  Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / (24 * 60 * 60 * 1000));

export const STAY_STATUSES: Record<string, string> = {
  REQUESTED: "Requested",
  CONFIRMED: "Confirmed",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
};

/** A request is answered, a confirmed stay can be cancelled, and a closed one reopened to undo a mistake. */
export const nextStayStatuses = (from: string) => {
  if (from === "REQUESTED") return ["CONFIRMED", "DECLINED"];
  return from === "CONFIRMED" ? ["CANCELLED"] : ["REQUESTED"];
};
