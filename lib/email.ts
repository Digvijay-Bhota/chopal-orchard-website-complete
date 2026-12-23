/** What each email says. Pure builders: nothing here sends (see notifications.ts). */

import { BUSINESS_TYPES, FREQUENCIES, PACKAGING, varietyName } from "./enquiry";
import { nightsBetween, STAY_TYPES, type StayType } from "./farmStay";
import { calendarDate, rupees } from "./format";
import { SITE_NAME, SITE_URL } from "./site";
import { TOUR_SLOTS } from "./tour";

export type Email = { subject: string; html: string };

/** Markup that is already safe. Only `html` makes it. */
class Html {
  constructor(readonly markup: string) {}
}

export const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A template that escapes every value, so none can be forgotten. Only markup made by it goes in as it is. */
function html(parts: TemplateStringsArray, ...values: unknown[]): Html {
  const show = (value: unknown): string =>
    value instanceof Html ? value.markup : Array.isArray(value) ? value.map(show).join("") : escapeHtml(value);
  return new Html(parts.reduce((out, part, i) => out + show(values[i - 1]) + part));
}

/** A subject is a mail header: a new line or control character in it could start another one. */
const cleanSubject = (subject: string) =>
  subject
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
    .trim()
    .slice(0, 200);

/** The frame every email shares. */
function email(subject: string, heading: string, body: Html, icon?: string): Email {
  const page = html`<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background-color: #f8fafc; padding: 20px; margin: 0; }
      .card { max-width: 500px; margin: 0 auto; background: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #e2e8f0; }
      .header { text-align: center; border-bottom: 1px solid #f1f5f9; padding-bottom: 20px; }
      .icon { font-size: 42px; margin-bottom: 10px; }
      .title { color: #16a34a; font-size: 24px; font-weight: bold; margin: 0; }
      .content { margin-top: 24px; color: #334155; line-height: 1.6; }
      .order-box { background: #f8fafc; border-radius: 12px; padding: 16px; margin: 20px 0; border: 1px solid #e2e8f0; }
      .info-box { background: #f8fafc; border-radius: 12px; padding: 14px 16px; margin: 12px 0; border: 1px solid #e2e8f0; }
      .label { margin: 8px 0 0 0; font-size: 13px; color: #64748b; }
      .value { margin: 0; font-weight: 600; color: #0f172a; white-space: pre-line; overflow-wrap: anywhere; }
      .mono { margin: 0; font-weight: bold; font-family: monospace; color: #0f172a; }
      .total { font-size: 20px; }
      .success-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 16px; margin: 20px 0; color: #065f46; }
      .warning-box { background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 16px; margin: 20px 0; color: #991b1b; font-weight: bold; }
      .button { display: inline-block; background-color: #16a34a; color: #ffffff !important; text-decoration: none; font-weight: 600; padding: 12px 24px; border-radius: 10px; }
      .footer { text-align: center; margin-top: 32px; font-size: 12px; color: #94a3b8; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="header">
        ${icon ? html`<div class="icon">${icon}</div>` : ""}
        <h1 class="title">${heading}</h1>
      </div>
      <div class="content">${body}</div>
      <div class="footer"><p>${SITE_NAME}, Shimla, Himachal Pradesh</p></div>
    </div>
  </body>
</html>`;
  return { subject: cleanSubject(subject), html: page.markup };
}

// ---------- To the customer ----------

const greeting = (name: string) => html`<p>Hi <strong>${name}</strong>,</p>`;

const orderBox = (orderNumber: string, more: Html | string = "") => html`<div class="order-box">
  <p class="label">Order Number:</p>
  <p class="mono">${orderNumber}</p>
  ${more}
</div>`;

const infoBox = (label: string, value: string, style = "value") => html`<div class="info-box">
  <p class="label">${label}</p>
  <p class="${style}">${value}</p>
</div>`;

const trackingBox = (trackingNumber?: string | null) =>
  trackingNumber ? infoBox("Tracking Number", trackingNumber, "mono") : "";

const longDate = (at: Date) =>
  at.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export function orderConfirmation(order: { customerName: string; orderNumber: string; amountPaid: number }) {
  return email(
    `Order Confirmed! ${order.orderNumber} - ${SITE_NAME}`,
    "Order Confirmed! 🍎",
    html`${greeting(order.customerName)}
<p>Thank you for buying directly from Chopal Apple Orchard! Your order has been placed and is now being prepared for shipping.</p>
${orderBox(order.orderNumber, html`<p class="label">Amount Paid:</p><p class="value total">${rupees(order.amountPaid)}</p>`)}
<p>We will notify you with the shipment tracking details as soon as your fresh Himalayan apples leave our farm.</p>`
  );
}

export function orderShipped(order: {
  customerName: string;
  orderNumber: string;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  deliveryDate?: Date | null;
}) {
  const link = order.trackingUrl?.startsWith("https://") ? order.trackingUrl : null;
  return email(
    `Your Order Has Shipped! ${order.orderNumber} - ${SITE_NAME}`,
    "Your Order Has Shipped! 🍎",
    html`${greeting(order.customerName)}
<p>Great news! Your fresh Himalayan apples from Chopal Apple Orchard have been shipped.</p>
${orderBox(order.orderNumber)}
${order.deliveryDate ? infoBox("Expected / Delivery Date", longDate(order.deliveryDate)) : ""}
${trackingBox(order.trackingNumber)}
${link ? html`<p style="text-align:center;margin:28px 0;"><a href="${link}" class="button">Track Shipment</a></p>` : ""}
<p>You can use the tracking information above to follow your shipment.</p>
<p>Thank you for supporting Chopal Apple Orchard.</p>`
  );
}

/** `now` is the date shown when the order has none. */
export function orderDelivered(
  order: { customerName: string; orderNumber: string; trackingNumber?: string | null; deliveryDate?: Date | null },
  now: Date
) {
  return email(
    `Your Order Has Been Delivered! ${order.orderNumber} - ${SITE_NAME}`,
    "Your Order Has Been Delivered!",
    html`${greeting(order.customerName)}
<div class="success-box">
  <strong>Your fresh Himalayan apples have been delivered successfully.</strong>
  <p style="margin:8px 0 0 0;">We hope you enjoy the taste of Chopal Apple Orchard!</p>
</div>
${orderBox(order.orderNumber)}
${infoBox("Delivered On", longDate(order.deliveryDate ?? now))}
${trackingBox(order.trackingNumber)}
<p>Thank you for supporting Chopal Apple Orchard and buying directly from our farm.</p>`,
    "🍎"
  );
}

// ---------- To the owner ----------

/** Rows with nothing in them are left out. */
const details = (rows: [label: string, value: unknown][]) => html`<div class="order-box">${rows
  .filter(([, value]) => value !== null && value !== undefined && value !== "")
  .map(([label, value]) => html`<p class="label">${label}</p><p class="value">${value}</p>`)}</div>`;

const adminButton = (path: string) =>
  html`<p style="text-align:center;margin:28px 0;"><a href="${SITE_URL + path}" class="button">Open in admin</a></p>`;

export type OrderAlert = {
  orderNumber: string;
  total: number;
  name: string;
  phone: string;
  address: string;
  items: { name: string; kg: number }[];
};

function orderRows(order: OrderAlert): [string, unknown][] {
  const grams = order.items.reduce((sum, item) => sum + Math.round(item.kg * 1000), 0);
  return [
    ["Order number", order.orderNumber],
    ["Items", order.items.map((item) => `${item.name}: ${item.kg} kg`).join("\n")],
    ["Total weight", `${grams / 1000} kg`],
    ["Order total", rupees(order.total)],
    ["Name", order.name],
    ["Phone", order.phone],
  ];
}

export function ownerNewOrder(order: OrderAlert) {
  return email(
    `New paid order ${order.orderNumber}: ${rupees(order.total)}`,
    "New paid order",
    html`<p>This order is paid. Please pack and ship it.</p>
${details([...orderRows(order), ["Delivery address", order.address]])}
${adminButton("/admin/orders")}`
  );
}

export function ownerRefundNeeded(order: OrderAlert, paymentId: string, reason: string | null) {
  return email(
    `REFUND NEEDED, do not ship: order ${order.orderNumber} (${rupees(order.total)})`,
    "Refund needed",
    html`<div class="warning-box">Money was received, but this order cannot be fulfilled. Do not pack or ship it.</div>
<p>Refund the payment in the Razorpay dashboard, then record it in admin. Call the buyer to explain.</p>
${details([["Why", reason], ["Payment ID", paymentId], ...orderRows(order)])}
${adminButton("/admin/orders?status=refund")}`
  );
}

/** `cancelled` when the order itself is not going out either. */
export function ownerSecondPayment(order: OrderAlert, paymentId: string, cancelled: boolean) {
  return email(
    `REFUND NEEDED: second payment on order ${order.orderNumber} (${rupees(order.total)})`,
    "Paid twice: refund needed",
    html`<div class="warning-box">This order was already paid, and a second payment was captured.</div>
<p>${
      cancelled
        ? "The order is cancelled, so refund this payment as well as the first one, in the Razorpay dashboard."
        : "Refund only the second payment below, in the Razorpay dashboard. The order itself is still good."
    }</p>
${details([["Second payment ID", paymentId], ...orderRows(order)])}
${adminButton("/admin/orders?status=refund")}`
  );
}

export function ownerVisitRequest(visit: {
  bookingNumber: string;
  tourDate: Date;
  tourSlot: string;
  guestCount: number;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  amount: number;
  specialRequests: string | null;
}) {
  const date = calendarDate(visit.tourDate.toISOString());
  const guests = `${visit.guestCount} ${visit.guestCount === 1 ? "guest" : "guests"}`;
  return email(
    `Visit request ${visit.bookingNumber}: ${date}, ${guests}`,
    "New visit request",
    html`<p><strong>Please call the person to confirm the visit.</strong></p>
${details([
  ["Reference", visit.bookingNumber],
  ["Date", date],
  ["Time", TOUR_SLOTS[visit.tourSlot] ?? visit.tourSlot],
  ["Guests", visit.guestCount],
  ["Name", visit.guestName],
  ["Phone", visit.guestPhone],
  ["Email", visit.guestEmail],
  ["Amount", rupees(visit.amount)],
  ["Note", visit.specialRequests],
])}
${adminButton("/admin/bookings")}`
  );
}

export function ownerStayRequest(stay: {
  requestNumber: string;
  stayType: StayType;
  guestCount: number;
  checkIn: Date;
  checkOut: Date;
  mealsWanted: boolean;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  specialRequests: string | null;
}) {
  const date = calendarDate(stay.checkIn.toISOString());
  const count = nightsBetween(stay.checkIn, stay.checkOut);
  return email(
    `Stay request ${stay.requestNumber}: ${date}, ${count} ${count === 1 ? "night" : "nights"}`,
    "New stay request",
    html`<p><strong>Please call the person to confirm the stay and agree the price.</strong></p>
<p>The request holds its place until you confirm or decline it in admin.</p>
${details([
  ["Reference", stay.requestNumber],
  ["Stay", STAY_TYPES[stay.stayType] ?? stay.stayType],
  ["People", stay.guestCount],
  ["Check-in", date],
  ["Check-out", calendarDate(stay.checkOut.toISOString())],
  ["Nights", count],
  ["Meals", stay.mealsWanted ? "Wanted" : "Not wanted"],
  ["Name", stay.guestName],
  ["Phone", stay.guestPhone],
  ["Email", stay.guestEmail],
  ["Note", stay.specialRequests],
])}
${adminButton("/admin/stays")}`
  );
}

export function ownerEnquiry(enquiry: {
  inquiryNumber: string;
  companyName: string;
  contactName: string;
  designation: string | null;
  phone: string;
  email: string;
  businessType: string;
  annualVolumeKg: number;
  targetPrice: number | null;
  varieties: string[];
  deliveryCity: string;
  deliveryState: string;
  deliveryPincode: string;
  packagingType: string;
  deliveryFrequency: string;
  startDate: Date;
  contractMonths: number;
  specialRequirements: string | null;
}) {
  return email(
    `Wholesale enquiry ${enquiry.inquiryNumber}`,
    "New wholesale enquiry",
    html`<p><strong>Please call the person about this enquiry.</strong></p>
${details([
  ["Reference", enquiry.inquiryNumber],
  ["Company", enquiry.companyName],
  ["Contact", enquiry.contactName],
  ["Role", enquiry.designation],
  ["Phone", enquiry.phone],
  ["Email", enquiry.email],
  ["Business type", BUSINESS_TYPES[enquiry.businessType] ?? enquiry.businessType],
  ["Apples per year", `${enquiry.annualVolumeKg.toLocaleString("en-IN")} kg`],
  ["Varieties", enquiry.varieties.map(varietyName).join(", ")],
  ["Deliver to", `${enquiry.deliveryCity}, ${enquiry.deliveryState} ${enquiry.deliveryPincode}`],
  ["Packaging", PACKAGING[enquiry.packagingType] ?? enquiry.packagingType],
  ["How often", FREQUENCIES[enquiry.deliveryFrequency] ?? enquiry.deliveryFrequency],
  ["Start date", calendarDate(enquiry.startDate.toISOString())],
  ["Months", enquiry.contractMonths],
  ["Target price per kg", enquiry.targetPrice === null ? null : rupees(enquiry.targetPrice)],
  ["Note", enquiry.specialRequirements],
])}
${adminButton("/admin/enquiries")}`
  );
}
