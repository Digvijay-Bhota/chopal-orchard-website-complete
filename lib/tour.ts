export const TOUR_PRICE_PER_GUEST = 500;
/** Our home can look after this many visitors in a day. */
export const TOUR_MAX_GUESTS = 10;

export const TOUR_SLOTS: Record<string, string> = {
  MORNING_9AM: "Morning, 9:00 AM",
  AFTERNOON_2PM: "Afternoon, 2:00 PM",
  SUNSET_5PM: "Sunset, 5:00 PM",
};

export const TOUR_TYPES: Record<string, string> = {
  HARVEST_WALK: "Harvest walk",
  PHOTOGRAPHY_TOUR: "Photography tour",
  FAMILY_PICNIC: "Family picnic",
  CORPORATE_RETREAT: "Company retreat",
  APPLE_PICKING: "Apple picking",
};

/** A new request is CONFIRMED in the database before anyone has called, so it reads "Booked". */
export const BOOKING_STATUSES: Record<string, string> = {
  CONFIRMED: "Booked",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "Did not come",
};

/** A booking can be closed, and a closed one reopened to undo a mistake. */
export const nextBookingStatuses = (from: string) =>
  from === "CONFIRMED" ? ["COMPLETED", "CANCELLED", "NO_SHOW"] : ["CONFIRMED"];
