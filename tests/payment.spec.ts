import { createHmac, randomUUID } from "node:crypto";
import { test, expect, APIRequestContext, Page } from "@playwright/test";
import { E2E_RAZORPAY_SECRET, E2E_WEBHOOK_SECRET } from "../playwright.config";

// The real payment routes, with made-up secrets, orders and Razorpay answers (see the fake-*.cjs files).

const sign = (text: string, secret: string) => createHmac("sha256", secret).update(text).digest("hex");

/** A new made-up order: 5 kg for ₹600, of an apple with 10 kg in stock. */
const newKey = () => randomUUID().slice(0, 13);

const captured = (key: string, amount = 60000) =>
  JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: { id: `pay_captured_${key}`, order_id: `order_fake_${key}`, status: "captured", amount, currency: "INR" },
      },
    },
  });

function webhook(request: APIRequestContext, body: string, signature = sign(body, E2E_WEBHOOK_SECRET)) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (signature) headers["x-razorpay-signature"] = signature;
  return request.post("/api/payment/webhook", { headers, data: Buffer.from(body) });
}

function verify(request: APIRequestContext, key: string, paymentId: string, signature?: string) {
  return request.post("/api/payment/verify", {
    data: {
      razorpay_order_id: `order_fake_${key}`,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature ?? sign(`order_fake_${key}|${paymentId}`, E2E_RAZORPAY_SECRET),
    },
  });
}

const order = async (request: APIRequestContext, key: string) =>
  (await (await request.get(`/api/orders/pay-${key}`)).json()).order;

/** Stock starts at 10 kg, so one 5 kg order leaves only the small box; two would leave none. */
async function expectStockTaken(page: Page, key: string, times: 0 | 1) {
  await page.goto(`/apples/pay-${key}`);
  await expect(page.getByRole("button", { name: /5 kg box/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: /10 kg box/ })).toBeEnabled({ enabled: times === 0 });
}

test("a webhook without a good signature is refused", async ({ request }) => {
  const key = newKey();
  const body = captured(key);
  expect((await webhook(request, body, "")).status()).toBe(400);
  expect((await webhook(request, body, sign(body, "another-secret"))).status()).toBe(400);
  const changed = await webhook(request, body.replace("60000", "60001"), sign(body, E2E_WEBHOOK_SECRET));
  expect(changed.status()).toBe(400);
  expect(await changed.json()).toEqual({ error: "Invalid signature" });
});

test("a signed event of another kind is ignored", async ({ request }) => {
  const response = await webhook(request, JSON.stringify({ event: "payment.failed" }));
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ message: "Event ignored" });
});

test("a captured payment pays the order once, however often it arrives", async ({ page, request }) => {
  const key = newKey();

  expect(await (await webhook(request, captured(key))).json()).toMatchObject({ alreadyProcessed: false });
  expect(await order(request, key)).toMatchObject({ paymentStatus: "COMPLETED", status: "PROCESSING" });
  await expectStockTaken(page, key, 1);

  const again = await webhook(request, captured(key));
  expect(again.status()).toBe(200);
  expect(await again.json()).toMatchObject({ alreadyProcessed: true });
  await expectStockTaken(page, key, 1);
});

test("a webhook with the wrong amount is refused", async ({ page, request }) => {
  const key = newKey();

  expect((await webhook(request, captured(key, 100))).status()).toBe(400);
  expect(await order(request, key)).toMatchObject({ paymentStatus: "PENDING" });
  await expectStockTaken(page, key, 0);
});

test("verify refuses missing fields and a bad signature", async ({ request }) => {
  const key = newKey();

  expect((await request.post("/api/payment/verify", { data: {} })).status()).toBe(400);
  const bad = await verify(request, key, `pay_captured_${key}`, sign("something else", E2E_RAZORPAY_SECRET));
  expect(bad.status()).toBe(400);
  expect(await bad.json()).toMatchObject({ error: "Invalid payment signature" });
  expect(await order(request, key)).toMatchObject({ paymentStatus: "PENDING" });
});

test("verify pays a captured order once", async ({ page, request }) => {
  const key = newKey();

  const first = await verify(request, key, `pay_captured_${key}`);
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ success: true, alreadyProcessed: false, orderId: `pay-${key}` });
  const again = await verify(request, key, `pay_captured_${key}`);
  expect(await again.json()).toMatchObject({ success: true, alreadyProcessed: true });
  await expectStockTaken(page, key, 1);
});

test("verify does not pay for a payment that is short or not yet captured", async ({ request }) => {
  const key = newKey();

  const short = await verify(request, key, `pay_short_${key}`);
  expect(short.status()).toBe(400);
  expect(await short.json()).toMatchObject({ error: "Payment amount does not match the order" });
  expect((await verify(request, key, `pay_authorized_${key}`)).status()).toBe(202);
  expect(await order(request, key)).toMatchObject({ paymentStatus: "PENDING" });
});

test("no payment order is made for bad details or too little stock", async ({ request }) => {
  const headers = { "x-real-ip": randomUUID() };
  const create = async (changes: object) => {
    const data = {
      productSlug: "sample-sold-out",
      quantityKg: 5,
      guestName: "Test Buyer",
      guestEmail: "buyer@example.test",
      guestPhone: "9000000000",
      shippingAddress: "1 Test Road",
      shippingCity: "Testville",
      shippingState: "Test State",
      shippingPincode: "110001",
      ...changes,
    };
    const response = await request.post("/api/payment/create-order", { headers, data });
    return [response.status(), (await response.json()).error];
  };

  expect(await create({ shippingPincode: "1" })).toEqual([400, expect.stringMatching(/pincode/)]);
  expect(await create({ quantityKg: 7 })).toEqual([400, expect.stringMatching(/5 kg or 10 kg boxes/)]);
  expect(await create({})).toEqual([400, "Only 2 kg is available"]);
});
