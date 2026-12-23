import { test } from "node:test";
import assert from "node:assert/strict";
import { orderDetails, readOrderId, type OrderDetailsDb } from "../lib/orderDetails";
import { trackOrder, type TrackDb } from "../lib/track";

const stored = {
  orderNumber: "CHP-ORD-D",
  status: "SHIPPED",
  shippingPhone: "+91 90000 00000",
  guestPhone: "9222222222",
  guestEmail: "buyer@example.test",
  shippingName: "Test Buyer",
  shippingAddress: "1 Test Road",
  shippingCity: "Testville",
  shippingState: "Test State",
  shippingPincode: "110001",
  trackingNumber: "SAMPLE-TRACK",
  trackingUrl: "https://courier.example/1",
  // Must never reach the caller.
  razorpayPaymentId: "pay_secret",
};

/** A new order number for each test, as the guess limit is kept per order. */
const db = (orderNumber: string, order: object = {}): OrderDetailsDb => ({
  order: { findUnique: async () => ({ ...stored, orderNumber, ...order }) as any },
});
const missing: OrderDetailsDb = { order: { findUnique: async () => null } };

const ask = (phone: unknown, ip: string) =>
  new Request("http://localhost/api/orders/id-1/details", {
    method: "POST",
    headers: { "x-real-ip": ip },
    body: JSON.stringify({ phone }),
  });

test("the shipping or buyer's phone shows the details and nothing else", async () => {
  for (const [i, phone] of ["9000000000", "+91 90000-00000", "92222 22222", "+919222222222"].entries()) {
    const res = await orderDetails(db("CHP-ORD-D1"), ask(phone, "d1"), `id-${i}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(await res.json(), {
      shippingName: "Test Buyer",
      shippingAddress: "1 Test Road",
      shippingCity: "Testville",
      shippingState: "Test State",
      shippingPincode: "110001",
      shippingPhone: "+91 90000 00000",
      guestEmail: "buyer@example.test",
      trackingNumber: "SAMPLE-TRACK",
      trackingUrl: "https://courier.example/1",
    });
  }
});

test("a wrong phone and a missing order look the same, also once limited", async () => {
  const answers = async (source: OrderDetailsDb, id: string) => {
    const seen: [number, string, string | null][] = [];
    for (let i = 0; i < 11; i++) {
      const res = await orderDetails(source, ask("9111111111", `d2-${id}-${i}`), id);
      seen.push([res.status, await res.text(), res.headers.get("cache-control")]);
    }
    return seen;
  };
  const wrong = await answers(db("CHP-ORD-D2"), "id-wrong");
  assert.deepEqual(wrong, await answers(missing, "id-missing"));
  assert.deepEqual([wrong[0][0], wrong[9][0], wrong[10][0]], [404, 404, 429]);
  assert.equal(wrong[0][2], "no-store");
});

test("an id that is not plain is not looked up", async () => {
  const none: OrderDetailsDb = { order: { findUnique: async () => assert.fail("looked up") } };
  for (const id of ["", "a b", "../x", "x".repeat(65)]) {
    assert.equal(readOrderId(id), null);
    assert.equal((await orderDetails(none, ask("9000000000", "d3"), id)).status, 404);
  }
  assert.equal(readOrderId(["id"]), null);
});

test("a phone that is not usable is refused without using a guess", async () => {
  for (let i = 0; i < 12; i++) {
    const res = await orderDetails(db("CHP-ORD-D4"), ask(i % 2 ? "123" : 9000000000, `d4-${i}`), "id-1");
    assert.equal(res.status, 400);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
  assert.equal((await orderDetails(db("CHP-ORD-D4"), ask("9000000000", "d4"), "id-1")).status, 200);
});

test("one address is limited, whatever it sends", async () => {
  for (let i = 0; i < 10; i++) await orderDetails(missing, ask("", "d5"), "id-1");
  const res = await orderDetails(db("CHP-ORD-D5"), ask("9000000000", "d5"), "id-1");
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("one order is limited across addresses, even for the right phone", async () => {
  for (let i = 0; i < 10; i++) await orderDetails(db("CHP-ORD-D6"), ask("9111111111", `d6-${i}`), "id-1");
  assert.equal((await orderDetails(db("CHP-ORD-D6"), ask("9000000000", "d6"), "id-1")).status, 429);
});

test("the guess limit is the one the track page uses", async () => {
  const tracked: TrackDb = { order: { findUnique: async () => stored as any } };
  const track = (ip: string) =>
    trackOrder(
      tracked,
      new Request("http://localhost/api/track", {
        method: "POST",
        headers: { "x-real-ip": ip },
        body: JSON.stringify({ orderNumber: "CHP-ORD-D7", phone: "9111111111" }),
      })
    );
  for (let i = 0; i < 6; i++) assert.equal((await track(`d7-t${i}`)).status, 404);
  for (let i = 0; i < 4; i++) {
    assert.equal((await orderDetails(db("CHP-ORD-D7"), ask("9111111111", `d7-${i}`), "id-1")).status, 404);
  }
  assert.equal((await orderDetails(db("CHP-ORD-D7"), ask("9000000000", "d7"), "id-1")).status, 429);
  assert.equal((await track("d7")).status, 429);
});

test("a tracking link that is not https is left out", async () => {
  const res = await orderDetails(db("CHP-ORD-D8", { trackingUrl: "javascript:alert(1)" }), ask("9000000000", "d8"), "id-1");
  assert.equal((await res.json()).trackingUrl, null);
});

test("a failure logs only the error's name and code", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const down: OrderDetailsDb = {
    order: {
      findUnique: async () => {
        throw Object.assign(new TypeError("Down for buyer@example.test 9000000000"), { code: "P1001" });
      },
    },
  };
  const res = await orderDetails(down, ask("9000000000", "d9"), "id-1");
  assert.equal(res.status, 500);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.doesNotMatch(await res.text(), /buyer|9000000000/);
  assert.deepEqual(log.mock.calls[0].arguments, ["[ORDER_DETAILS_ERROR]", "TypeError", "P1001"]);
});
