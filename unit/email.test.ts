import { test } from "node:test";
import assert from "node:assert/strict";
import {
  orderConfirmation,
  orderDelivered,
  orderShipped,
  ownerEnquiry,
  ownerNewOrder,
  ownerRefundNeeded,
  ownerSecondPayment,
  ownerStayRequest,
  ownerVisitRequest,
  type Email,
} from "../lib/email";

/** Text that would break out of the page or the subject line if it were not escaped. Each field gets its own. */
const bad = (field: string) => `"'></p><x-${field}>&\r\nBcc: ${field}@example.test`;

function assertSafe({ subject, html }: Email, fields: string[]) {
  assert.doesNotMatch(subject, /[\r\n\u0000-\u001f\u2028\u2029]/);
  assert.doesNotMatch(html, /<x-/);
  assert.doesNotMatch(html, /"'>/);
  for (const field of fields) {
    // Shown, and escaped.
    assert.ok(html.includes(`&#34;&#39;&#62;&#60;/p&#62;&#60;x-${field}&#62;&#38;`), `${field} is missing`);
  }
}

const day = new Date("2027-01-05T00:00:00Z");

test("the order confirmation escapes every value and keeps its wording", () => {
  const email = orderConfirmation({ customerName: bad("name"), orderNumber: bad("number"), amountPaid: 123456.5 });
  assertSafe(email, ["name", "number"]);
  assert.match(email.subject, /^Order Confirmed! .* - Chopal Apple Orchard$/);
  assert.match(email.html, /Thank you for buying directly from Chopal Apple Orchard!/);
  assert.match(email.html, /We will notify you with the shipment tracking details/);
  assert.match(email.html, /₹1,23,456\.50/);
});

test("the shipping email escapes every value and links to https only", () => {
  const order = { customerName: bad("name"), orderNumber: bad("number"), trackingNumber: bad("tracking"), deliveryDate: day };
  const email = orderShipped({ ...order, trackingUrl: `https://track.example.test/${bad("link")}` });
  assertSafe(email, ["name", "number", "tracking", "link"]);
  assert.match(email.subject, /^Your Order Has Shipped! /);
  assert.match(email.html, /Great news! Your fresh Himalayan apples/);
  assert.match(email.html, /05 January 2027/);
  assert.match(email.html, /<a href="https:\/\/track\.example\.test\/[^"<>]*" class="button">Track Shipment<\/a>/);

  for (const trackingUrl of ["http://track.example.test/1", "javascript:alert(1)", "//track.example.test", null]) {
    assert.doesNotMatch(orderShipped({ ...order, trackingUrl }).html, /href=|Track Shipment/, String(trackingUrl));
  }
});

test("the delivery email escapes every value and falls back to today's date in India", () => {
  const order = { customerName: bad("name"), orderNumber: bad("number"), trackingNumber: bad("tracking") };
  // Already 6 January in India.
  const email = orderDelivered(order, new Date("2027-01-05T19:00:00Z"));
  assertSafe(email, ["name", "number", "tracking"]);
  assert.match(email.subject, /^Your Order Has Been Delivered! /);
  assert.match(email.html, /apples have been delivered successfully\./);
  assert.match(email.html, /06 January 2027/);
});

const alert = {
  orderNumber: bad("number"),
  total: 1250,
  name: bad("name"),
  phone: bad("phone"),
  address: bad("address"),
  items: [
    { name: bad("apple"), kg: 5 },
    { name: "Second", kg: 10 },
  ],
};
const alertFields = ["number", "name", "phone", "apple"];

test("the new order alert has what is needed to pack it, escaped", () => {
  const email = ownerNewOrder(alert);
  assertSafe(email, [...alertFields, "address"]);
  assert.match(email.subject, /^New paid order .*: ₹1,250$/);
  assert.match(email.html, /Second: 10 kg/);
  assert.match(email.html, /15 kg/);
  assert.match(email.html, /₹1,250/);
  assert.match(email.html, /https:\/\/chopal\.pahadiroots\.com\.de\/admin\/orders/);
});

test("refund alerts say not to ship, in words unlike a new order", () => {
  const refund = ownerRefundNeeded(alert, bad("payment"), bad("reason"));
  assertSafe(refund, [...alertFields, "payment", "reason"]);
  assert.match(refund.subject, /^REFUND NEEDED, do not ship/);
  assert.match(refund.html, /Do not pack or ship it/);
  assert.doesNotMatch(refund.html, /Please pack and ship/);

  const second = ownerSecondPayment(alert, bad("payment"), false);
  assertSafe(second, [...alertFields, "payment"]);
  assert.match(second.subject, /^REFUND NEEDED: second payment/);
  assert.match(second.html, /Refund only the second payment/);
  assert.match(ownerSecondPayment(alert, "pay_2", true).html, /refund this payment as well as the first one/);
});

test("the visit alert says to call, escaped", () => {
  const email = ownerVisitRequest({
    bookingNumber: bad("number"),
    tourDate: day,
    tourSlot: bad("slot"),
    guestCount: 2,
    guestName: bad("name"),
    guestPhone: bad("phone"),
    guestEmail: bad("email"),
    amount: 1000,
    specialRequests: bad("note"),
  });
  assertSafe(email, ["number", "slot", "name", "phone", "email", "note"]);
  assert.match(email.html, /Please call the person/);
  assert.match(email.html, /https:\/\/chopal\.pahadiroots\.com\.de\/admin\/bookings/);
  assert.match(email.subject, /Tue, 5 Jan.* 2027, 2 guests$/);
});

test("the enquiry alert says to call, escaped", () => {
  const text = [
    "inquiryNumber",
    "companyName",
    "contactName",
    "designation",
    "phone",
    "email",
    "businessType",
    "deliveryCity",
    "deliveryState",
    "deliveryPincode",
    "packagingType",
    "deliveryFrequency",
    "specialRequirements",
  ];
  const values = Object.fromEntries(text.map((field) => [field, bad(field)])) as Record<string, string>;
  const email = ownerEnquiry({
    ...(values as any),
    annualVolumeKg: 250000,
    targetPrice: 95.5,
    varieties: [bad("variety"), "FUJI"],
    startDate: day,
    contractMonths: 12,
  });
  assertSafe(email, [...text, "variety"]);
  assert.match(email.html, /Please call the person/);
  assert.match(email.html, /2,50,000 kg/);
  assert.match(email.html, /₹95\.50/);
  assert.match(email.html, /Fuji/);
  assert.match(email.html, /https:\/\/chopal\.pahadiroots\.com\.de\/admin\/enquiries/);
});

test("the stay request alert escapes every value and links to admin", () => {
  const email = ownerStayRequest({
    requestNumber: bad("number"),
    stayType: "HALL",
    guestCount: 4,
    checkIn: new Date("2027-09-11T00:00:00Z"),
    checkOut: new Date("2027-09-13T00:00:00Z"),
    mealsWanted: true,
    guestName: bad("name"),
    guestPhone: bad("phone"),
    guestEmail: bad("email"),
    specialRequests: bad("note"),
  });
  assertSafe(email, ["number", "name", "phone", "email", "note"]);
  assert.match(email.subject, /^Stay request .*, 2 nights$/);
  for (const text of ["Bed in the hall", "11 Sept", "13 Sept", "Wanted", "confirm the stay and agree the price"]) {
    assert.ok(email.html.includes(text), text);
  }
  assert.match(email.html, /href="https:\/\/chopal\.pahadiroots\.com\.de\/admin\/stays"/);
  assert.doesNotMatch(email.html, /₹/);
});
