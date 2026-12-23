import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

// The test server has farm stays closed. The open form is covered in unit/farmStay.test.ts.

test("closed, the section only says what is planned", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#farm-stay");
  await expect(section).toContainText("Coming later");
  await expect(section).toContainText("Bookings are not open yet.");
  await expect(section.locator("form, input, select, textarea")).toHaveCount(0);
  await expect(section.getByRole("link", { name: "Ask about stays on WhatsApp" })).toHaveAttribute(
    "href",
    `https://wa.me/917626998813?text=${encodeURIComponent("Hi! Please tell me when farm stays open.")}`
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("closed, a stay request is refused", async ({ request }) => {
  const response = await request.post("/api/farm-stays", { headers: { "x-real-ip": randomUUID() }, data: {} });
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({ error: "Stay requests are not open yet. Please message us on WhatsApp." });
});
