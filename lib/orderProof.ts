import { allow } from "@/lib/rateLimit";

/** How a buyer shows an order is theirs: its number and the phone used for it. */

export function readOrderNumber(value: unknown) {
  const orderNumber = typeof value === "string" ? value.trim().toUpperCase() : "";
  return /^[A-Z0-9-]{5,60}$/.test(orderNumber) ? orderNumber : null;
}

const lastTen = (value: string) => value.replace(/\D/g, "").slice(-10);

export const readPhone = (value: unknown) => (typeof value === "string" && lastTen(value).length === 10 ? value : null);

export function phoneMatches(entered: string, order: { shippingPhone: string; guestPhone: string | null }) {
  const digits = lastTen(entered);
  return digits.length === 10 && [order.shippingPhone, order.guestPhone].some((stored) => !!stored && lastTen(stored) === digits);
}

/** One counter per order for every form, so using another form or address gives no extra guesses. */
export const allowOrderGuess = (orderNumber: string) => allow(`track-order:${orderNumber}`, 10, 60 * 60);

/** Answers that hold anything about an order must never be cached. */
export function privateReply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export const tooMany = () => privateReply({ error: "Too many attempts. Please wait a while and try again." }, 429);
