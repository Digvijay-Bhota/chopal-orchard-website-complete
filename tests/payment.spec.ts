import { randomUUID } from "node:crypto";
import { test, expect, APIRequestContext, Page } from "@playwright/test";
import { E2E_RAZORPAY_SECRET, E2E_WEBHOOK_SECRET } from "../playwright.config";
import { captured, sign, verify, webhook } from "./helpers";

// The real payment routes, with made-up secrets, orders and Razorpay answers (see the fake-*.cjs files).

/** A new made-up order: 5 kg for ₹600, of an apple with 10 kg in stock. */
const newKey = () => randomUUID().slice(0, 13);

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

/** What the fake order holds that the link alone must not show. */
const PRIVATE = ["Test Buyer", "1 Test Road", "Testville", "Test State", "110001", "9000000000", "0000", "buyer@example.test"];

test("the link alone shows no contact or delivery details; the order phone does", async ({ page, request }, info) => {
  const key = newKey();
  // Its own address, so the limit on tries is not shared with other runs.
  await page.setExtraHTTPHeaders({ "x-real-ip": `details-${info.project.name}-${key}` });
  await webhook(request, captured(key));

  const response = await request.get(`/api/orders/pay-${key}`);
  expect(response.headers()["cache-control"]).toBe("no-store");
  const { order: shown } = await response.json();
  // The fake order has no delivery charge or date, so those are absent.
  expect(Object.keys(shown).sort()).toEqual(["items", "orderNumber", "paymentStatus", "status", "total"]);
  expect(shown.items).toEqual([{ quantityKg: 5, product: { name: "Sample Apple Ordered" } }]);
  for (const value of PRIVATE.filter((value) => value !== "0000")) expect(await response.text()).not.toContain(value);
  // The HTML as served, before any script has run.
  const html = await (await request.get(`/checkout/success?orderId=pay-${key}`)).text();
  for (const value of ["Test Buyer", "1 Test Road", "9000000000", "buyer@example.test"]) expect(html).not.toContain(value);

  await page.goto(`/checkout/success?orderId=pay-${key}`);
  const show = page.getByRole("button", { name: "Show delivery details" });
  await expect(show).toBeVisible();
  // The order number is made of hex digits, which could hold "0000" by chance.
  const text = async () => (await page.locator("main").innerText()).replaceAll(`SAMPLE-${key}`, "");
  for (const value of PRIVATE) expect(await text()).not.toContain(value);

  const phone = page.getByLabel("Phone number used for the order");
  await phone.fill("9111111111");
  await show.click();
  await expect(page.getByRole("alert").filter({ hasText: "does not match" })).toBeVisible();
  for (const value of PRIVATE) expect(await text()).not.toContain(value);

  await phone.fill("+91 90000 00000");
  await show.click();
  const address = page.locator("address");
  for (const value of ["Test Buyer", "1 Test Road", "Testville", "110001", "9000000000", "buyer@example.test"]) {
    await expect(address).toContainText(value);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(page.url()).not.toContain("90000");

  await page.reload();
  await expect(show).toBeVisible();
  await expect(address).toHaveCount(0);
});
