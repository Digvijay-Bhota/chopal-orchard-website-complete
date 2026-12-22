import { test, expect, BrowserContext, Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { E2E_SECRET } from "../playwright.config";

// The admin pages are real; their APIs are stubbed, so no database is needed.

async function signInAsAdmin(context: BrowserContext) {
  const value = await encode({ token: { role: "ADMIN" }, secret: E2E_SECRET });
  await context.addCookies([{ name: "next-auth.session-token", value, url: "http://localhost:3123" }]);
}

const product = (id: string, name: string, stockKg: number) => ({
  id,
  slug: id,
  name,
  variety: "ROYAL_DELICIOUS",
  tagline: "Test only",
  description: "Test only",
  shortDesc: "Test only",
  pricePerKg: 100,
  stockKg,
  isAvailable: true,
  isPreOrder: false,
  images: [],
  harvestStart: null,
  harvestEnd: null,
  preOrderOpens: null,
  preOrderCloses: null,
});

async function stubProducts(page: Page) {
  const saved: any[] = [];
  await page.route("**/api/products", (route) => {
    if (route.request().method() === "PUT") {
      saved.push(route.request().postDataJSON());
      return route.fulfill({ json: { name: "Saved" } });
    }
    return route.fulfill({ json: [product("first", "First Apple", 100), product("second", "Second Apple", 40)] });
  });
  return saved;
}

const editButton = (page: Page, name: string) =>
  page.locator("article", { hasText: name }).getByRole("button", { name: "Edit" });

test("saving a product sends stock only when it was changed", async ({ page, context }) => {
  await signInAsAdmin(context);
  const saved = await stubProducts(page);
  await page.goto("/admin/products");

  await editButton(page, "First Apple").click();
  const form = page.locator("#edit-product");
  await form.getByLabel(/price per kg/i).fill("120");
  await form.getByRole("button", { name: "Save Changes" }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toMatchObject({ id: "first", pricePerKg: 120 });
  expect(saved[0]).not.toHaveProperty("stockKg");

  await editButton(page, "First Apple").click();
  await form.getByLabel(/stock in kg/i).fill("80");
  await form.getByRole("button", { name: "Save Changes" }).click();
  await expect.poll(() => saved.length).toBe(2);
  expect(saved[1].stockKg).toBe(80);
});

test("switching products reloads the edit form", async ({ page, context }) => {
  await signInAsAdmin(context);
  await stubProducts(page);
  await page.goto("/admin/products");

  await editButton(page, "First Apple").click();
  await editButton(page, "Second Apple").click();
  await expect(page.locator("#edit-product").getByLabel(/stock in kg/i)).toHaveValue("40");
});
