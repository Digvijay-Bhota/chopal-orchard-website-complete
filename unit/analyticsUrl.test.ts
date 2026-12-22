import { test } from "node:test";
import assert from "node:assert/strict";
import { analyticsUrl } from "../lib/analyticsUrl";

test("analytics never sees order links or admin pages", () => {
  assert.equal(analyticsUrl("https://shop.test/checkout/success?orderId=abc"), "https://shop.test/checkout/success");
  assert.equal(analyticsUrl("https://shop.test/track?order=CHP-1#x"), "https://shop.test/track");
  assert.equal(analyticsUrl("https://shop.test/admin/orders?q=9000000000"), null);
  assert.equal(analyticsUrl("https://shop.test/admin"), null);
  assert.equal(analyticsUrl("https://shop.test/apples/fuji"), "https://shop.test/apples/fuji");
});
