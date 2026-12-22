import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_DETAILS, validateDetails } from "../lib/checkoutFields";

test("every empty field gets its own message", () => {
  assert.equal(Object.keys(validateDetails(EMPTY_DETAILS)).length, 7);
});

test("valid details pass, bad formats do not", () => {
  const good = {
    guestName: "Test Buyer",
    guestPhone: "90000 00000",
    guestEmail: "buyer@example.com",
    shippingAddress: "1 Test Road",
    shippingCity: "Testville",
    shippingState: "Test State",
    shippingPincode: "110001",
  };
  assert.deepEqual(validateDetails(good), {});
  assert.deepEqual(
    Object.keys(validateDetails({ ...good, guestPhone: "123", guestEmail: "x", shippingPincode: "1" })).sort(),
    ["guestEmail", "guestPhone", "shippingPincode"]
  );
});
