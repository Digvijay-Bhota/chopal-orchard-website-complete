import { indiaDate } from "./dashboard";
import type { loadOrderExport } from "./orderSearch";
import { statusLabel } from "./orderStatus";
import { toPaise } from "./refunds";

function csvCell(value: string | number) {
  if (typeof value === "number") return String(value);
  // A spreadsheet would run these as formulas, so mark them as plain text.
  const safe = /^\s*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** The byte order mark makes Excel read the file as UTF-8. */
export const toCsv = (rows: (string | number)[][]) =>
  "\uFEFF" + rows.map((row) => `${row.map(csvCell).join(",")}\r\n`).join("");

/** "2026-12-22 15:30" in India time. */
const indiaDateTime = (at: Date) =>
  `${indiaDate(at)} ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}`;

const HEADINGS = [
  "Order number",
  "Date (India)",
  "Name",
  "Phone",
  "Email",
  "Address",
  "City",
  "State",
  "Pincode",
  "Items",
  "Total kg",
  "Total",
  "Refunded",
  "Payment status",
  "Order status",
  "Refund required",
  "Tracking number",
];

export function ordersCsv(orders: Awaited<ReturnType<typeof loadOrderExport>>) {
  const rows = orders.map((order) => [
    order.orderNumber,
    indiaDateTime(order.createdAt),
    order.shippingName,
    order.shippingPhone || order.guestPhone || "",
    order.guestEmail || order.user?.email || "",
    order.shippingAddress,
    order.shippingCity,
    order.shippingState,
    order.shippingPincode,
    order.items.map((item) => `${item.product.name} ${Number(item.quantityKg)} kg`).join("; "),
    // Added in hundredths, so there is no decimal drift.
    order.items.reduce((sum, item) => sum + Math.round(Number(item.quantityKg) * 100), 0) / 100,
    Number(order.total),
    // Out of the total, so a second payment's refund is left out.
    order.refunds.reduce((sum, refund) => sum + (refund.extraPayment ? 0 : toPaise(refund.amount)), 0) / 100,
    order.paymentStatus,
    statusLabel(order.status),
    order.refundRequired ? "Yes" : "No",
    order.trackingNumber || "",
  ]);
  return toCsv([HEADINGS, ...rows]);
}
