import { randomUUID } from "node:crypto";
import { test, expect, Page } from "@playwright/test";
import { E2E_ADMIN_PASSWORD } from "../playwright.config";
import { signInAs } from "./helpers";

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

test("a signed-in admin has an Admin link on the site, and can log out", async ({ page }, info) => {
  const menu = async () => {
    if (info.project.name === "phone") await page.getByRole("button", { name: "Menu" }).click();
    return page.getByRole("navigation", { name: "Main" });
  };

  await signIn(page, "admin@example.test", E2E_ADMIN_PASSWORD);
  await expect(page).toHaveURL("/admin/dashboard");
  await page.getByRole("link", { name: "View site" }).click();
  await expect(page).toHaveURL("/");
  await (await menu()).getByRole("link", { name: "Admin" }).click();
  await expect(page).toHaveURL("/admin/dashboard");

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/");
  await expect((await menu()).getByRole("link", { name: "Apples" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  expect((await page.request.get("/api/admin/orders/x")).status()).toBe(401);
});

test("signing in returns an admin to the page they asked for", async ({ page }) => {
  await page.route("**/api/orders", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login\?callbackUrl=/);
  await page.getByLabel("Email").fill("admin@example.test");
  await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("/admin/orders");
});

test("a visitor sees no Admin link and is sent no sign-in cookies", async ({ page, context }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  expect(await context.cookies()).toEqual([]);
});

test("a customer account sees no Admin link, even where an admin has signed in before", async ({ page, context }) => {
  await signInAs(context, "CUSTOMER");
  await page.addInitScript(() => localStorage.setItem("chopal.admin", "1"));
  const answered = page.waitForResponse("**/api/auth/session");
  await page.goto("/");
  await answered;
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
});
