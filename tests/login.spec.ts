import { randomUUID } from "node:crypto";
import { test, expect, Page } from "@playwright/test";
import { E2E_ADMIN_PASSWORD } from "../playwright.config";

// A real sign-in through NextAuth, against the made-up accounts in fake-prisma.cjs.

// Sign-ins are limited per address, so every test uses its own.
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-real-ip": randomUUID() });
  // Only the sign-in matters here, not the dashboard's numbers.
  await page.route("**/api/admin/dashboard", (route) => route.fulfill({ status: 503, json: {} }));
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("the right password opens the dashboard and the admin APIs", async ({ page }) => {
  expect((await page.request.get("/api/admin/orders/x")).status()).toBe(401);
  await signIn(page, "admin@example.test", E2E_ADMIN_PASSWORD);
  await expect(page).toHaveURL("/admin/dashboard");
  // Past the admin check: the made-up database simply has no such order.
  expect((await page.request.get("/api/admin/orders/x")).status()).toBe(404);
});

const refused = [
  ["a wrong password", "admin@example.test", "not-the-password"],
  ["an unknown email", "nobody@example.test", E2E_ADMIN_PASSWORD],
  ["an account that is not an admin", "customer@example.test", E2E_ADMIN_PASSWORD],
];

for (const [name, email, password] of refused) {
  test(`${name} is refused`, async ({ page }) => {
    await signIn(page, email, password);
    await expect(page.getByRole("alert").filter({ hasText: "Invalid admin email or password." })).toBeVisible();
    await expect(page).toHaveURL("/admin/login");
    expect((await page.request.get("/api/admin/orders/x")).status()).toBe(401);
  });
}
