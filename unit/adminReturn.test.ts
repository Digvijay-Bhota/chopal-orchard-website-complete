import { test } from "node:test";
import assert from "node:assert/strict";
import { adminReturnPath } from "../lib/adminReturn";

test("an admin page that was asked for is returned to, with its filters", () => {
  assert.equal(adminReturnPath("/admin/orders"), "/admin/orders");
  assert.equal(adminReturnPath("/admin/orders?status=PENDING"), "/admin/orders?status=PENDING");
});

test("anything else goes to the dashboard", () => {
  for (const wanted of [
    null,
    "",
    "/",
    "/admin",
    "/admin/login",
    "/checkout",
    "/admin/../checkout",
    "https://example.com/admin/orders",
    "//example.com/admin/orders",
    "/\\example.com/admin/orders",
    "javascript:alert(1)",
    "http://[",
  ]) {
    assert.equal(adminReturnPath(wanted), "/admin/dashboard", String(wanted));
  }
});
