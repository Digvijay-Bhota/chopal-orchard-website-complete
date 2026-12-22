import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryCharge } from "../lib/delivery";

test("charges for every 5 kg inside the delivery area", () => {
  assert.equal(deliveryCharge("110001", 5), 200);
  assert.equal(deliveryCharge("160017", 10), 400);
  assert.equal(deliveryCharge("171001", 50), 2000);
  assert.equal(deliveryCharge("201301", 5), 200);
});

test("gives no charge outside the area or for a bad pincode", () => {
  assert.equal(deliveryCharge("560001", 5), null);
  assert.equal(deliveryCharge("208001", 5), null);
  assert.equal(deliveryCharge("1100", 5), null);
  assert.equal(deliveryCharge("", 5), null);
});
