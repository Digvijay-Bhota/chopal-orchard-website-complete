import { createHmac } from "node:crypto";
import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { E2E_RAZORPAY_SECRET, E2E_SECRET, E2E_WEBHOOK_SECRET } from "../playwright.config";

/** Sets a session cookie signed with the fake test secret. */
export async function signInAs(context: BrowserContext, role = "ADMIN") {
  const value = await encode({ token: { role }, secret: E2E_SECRET });
  await context.addCookies([{ name: "next-auth.session-token", value, url: "http://localhost:3123" }]);
}

/** Stubs Razorpay and order creation, so no payment can happen. Returns what was sent. */
export async function stubPayment(page: Page) {
  const sent: any[] = [];
  await page.route("https://checkout.razorpay.com/**", (route) => route.abort());
  await page.route("**/api/payment/create-order", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      json: { razorpayOrderId: "order_test", dbOrderId: "db_test", amount: 100000, keyId: "rzp_test_fake" },
    });
  });
  await page.addInitScript(() => {
    (window as any).Razorpay = class {
      constructor(private options: any) {}
      on() {}
      open() {
        this.options.handler({
          razorpay_order_id: "order_test",
          razorpay_payment_id: "pay_test",
          razorpay_signature: "00",
        });
      }
    };
  });
  return sent;
}

export async function fillDetails(page: Page) {
  await page.getByLabel("Full name", { exact: true }).first().fill("Test Buyer");
  const form = page.locator("#checkout");
  await form.getByLabel("Email").fill("buyer@example.com");
  await form.getByLabel("Phone").fill("9000000000");
  await form.getByLabel("Address").fill("1 Test Road");
  await form.getByLabel("City").fill("Testville");
  await form.getByLabel("State").fill("Test State");
  await form.getByLabel("Pincode (6 digits)").fill("110001");
}

// Payments as Razorpay would report them, for the made-up order order_fake_<key>.

export const sign = (text: string, secret: string) => createHmac("sha256", secret).update(text).digest("hex");

export const captured = (key: string, amount = 60000) =>
  JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: { id: `pay_captured_${key}`, order_id: `order_fake_${key}`, status: "captured", amount, currency: "INR" },
      },
    },
  });

export function webhook(request: APIRequestContext, body: string, signature = sign(body, E2E_WEBHOOK_SECRET)) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (signature) headers["x-razorpay-signature"] = signature;
  return request.post("/api/payment/webhook", { headers, data: Buffer.from(body) });
}

export function verify(request: APIRequestContext, key: string, paymentId: string, signature?: string) {
  return request.post("/api/payment/verify", {
    data: {
      razorpay_order_id: `order_fake_${key}`,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature ?? sign(`order_fake_${key}|${paymentId}`, E2E_RAZORPAY_SECRET),
    },
  });
}
