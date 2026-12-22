import { test } from "node:test";
import assert from "node:assert/strict";
import { trackOrder, type TrackDb } from "../lib/track";

const stored = {
  status: "SHIPPED",
  trackingUrl: "https://courier.example/1",
  shippingPhone: "+91 90000 00000",
  guestPhone: "9000000000",
  // Must never reach the caller.
  shippingAddress: "1 Test Road",
};

const db = (order: object | null = stored): TrackDb => ({
  order: { findUnique: async () => order as any },
});

const ask = (body: object, ip: string) =>
  new Request("http://localhost/api/track", {
    method: "POST",
    headers: { "x-real-ip": ip },
    body: JSON.stringify(body),
  });

test("the right phone gets the status and tracking link only", async () => {
  const res = await trackOrder(db(), ask({ orderNumber: "chp-ord-1-aaa", phone: "9000000000" }, "1"));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "SHIPPED", trackingUrl: "https://courier.example/1" });
});

test("a wrong phone and a missing order look the same", async () => {
  const wrong = await trackOrder(db(), ask({ orderNumber: "CHP-ORD-2", phone: "9111111111" }, "2"));
  const missing = await trackOrder(db(null), ask({ orderNumber: "CHP-ORD-3", phone: "9000000000" }, "2"));
  assert.equal(wrong.status, 404);
  assert.equal(missing.status, 404);
  assert.deepEqual(await wrong.json(), await missing.json());
});

test("a link that is not https is left out", async () => {
  const res = await trackOrder(
    db({ ...stored, trackingUrl: "javascript:alert(1)" }),
    ask({ orderNumber: "CHP-ORD-4", phone: "9000000000" }, "3")
  );
  assert.equal((await res.json()).trackingUrl, null);
});

test("one address is limited", async () => {
  for (let i = 0; i < 10; i++) {
    await trackOrder(db(null), ask({ orderNumber: `CHP-ORD-L${i}`, phone: "9000000000" }, "4"));
  }
  const res = await trackOrder(db(), ask({ orderNumber: "CHP-ORD-L99", phone: "9000000000" }, "4"));
  assert.equal(res.status, 429);
});

test("one order is limited across addresses", async () => {
  for (let i = 0; i < 10; i++) {
    await trackOrder(db(), ask({ orderNumber: "CHP-ORD-SAME", phone: "9111111111" }, `5-${i}`));
  }
  const res = await trackOrder(db(), ask({ orderNumber: "CHP-ORD-SAME", phone: "9000000000" }, "6"));
  assert.equal(res.status, 429);
});
