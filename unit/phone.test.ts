import { test } from "node:test";
import assert from "node:assert/strict";
import { telHref, whatsappHref, whatsappNumber } from "../lib/phone";

test("Indian numbers typed in different ways give one WhatsApp number", () => {
  for (const typed of ["98765 43210", "09876543210", "+91 98765-43210", "919876543210", "(+91) 98765.43210"]) {
    assert.equal(whatsappNumber(typed), "919876543210", typed);
  }
});

test("a 10 digit number starting 91 is still a local number", () => {
  assert.equal(whatsappNumber("9198765432"), "919198765432");
});

test("another country keeps its digits", () => {
  assert.equal(whatsappNumber("+44 20 7946 0958"), "442079460958");
});

test("anything unclear gives no WhatsApp number", () => {
  const unclear = [
    "",
    "12345",
    "1772628000",
    "01772 628000",
    "44 20 7946 0958",
    "0091 98765 43210",
    "+91 098765 43210",
    "+91 12345",
    "98765 43210 / 91234 56789",
    "98765 43210 ext 2",
    "9876+543210",
  ];
  for (const typed of unclear) assert.equal(whatsappNumber(typed), null, typed);
});

test("what was typed cannot add anything to a link", () => {
  assert.equal(telHref("+91 98765-43210"), "tel:+919876543210");
  assert.equal(telHref("123?x=1&y=#"), "tel:123%3Fx%3D1%26y%3D%23");
  assert.equal(
    whatsappHref("9876543210", "About A&B #1?"),
    "https://wa.me/919876543210?text=About%20A%26B%20%231%3F"
  );
  assert.equal(whatsappHref("nope", "Hello"), null);
});
