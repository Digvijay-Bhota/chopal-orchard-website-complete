import type { BrowserContext, Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { E2E_SECRET } from "../playwright.config";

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
