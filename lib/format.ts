export function rupees(amount: number) {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** Short amounts for chart axes, the Indian way: ₹500, ₹5k, ₹1.2L, ₹3Cr. */
export function shortRupees(amount: number) {
  const [size, suffix] =
    amount >= 1e7 ? [1e7, "Cr"] : amount >= 1e5 ? [1e5, "L"] : amount >= 1e3 ? [1e3, "k"] : [1, ""];
  return `₹${(amount / size).toLocaleString("en-IN", { maximumFractionDigits: 2 })}${suffix}`;
}

/** "2026-12-22" as "22 Dec". */
export const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** A stored calendar date (UTC midnight), such as "Sun, 27 Dec 2026". */
export const calendarDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** A moment in India time, such as "22 Dec, 3:30 pm". */
export const indiaTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

/** The India time of day, such as "3:30 pm". */
export const indiaClock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** The India date of a moment, such as "22 Dec 2026". */
export const indiaDay = (at: Date | string) =>
  new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
