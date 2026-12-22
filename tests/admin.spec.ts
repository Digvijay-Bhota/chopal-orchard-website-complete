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

test("orders can be opened and closed", async ({ page, context }) => {
  await signInAsAdmin(context);
  await page.route("**/api/orders", (route) => route.fulfill({ json: [order] }));
  await page.goto("/admin/orders");

  await page.getByRole("button", { name: "View details" }).click();
  await expect(page.getByRole("heading", { name: "Order details" })).toBeVisible();
  await expect(page.getByText(/REFUND REQUIRED/)).toBeVisible();
  await page.getByRole("button", { name: "Back to orders" }).click();
  await expect(page.getByRole("button", { name: "View details" })).toBeVisible();
});

const order = {
  id: "o1",
  orderNumber: "CHP-ORD-1-TEST",
  status: "CANCELLED",
  paymentStatus: "COMPLETED",
  refundRequired: true,
  refundReason: "Paid but stock was not available",
  total: "500",
  subtotal: "500",
  shippingCost: "0",
  tax: "0",
  currency: "INR",
  guestName: "Test Buyer",
  guestEmail: "buyer@example.com",
  guestPhone: "9000000000",
  shippingName: "Test Buyer",
  shippingAddress: "1 Test Road",
  shippingCity: "Testville",
  shippingState: "Test State",
  shippingPincode: "110001",
  shippingPhone: "9000000000",
  createdAt: "2026-01-01T10:00:00.000Z",
  updatedAt: "2026-01-01T10:00:00.000Z",
  items: [
    {
      id: "i1",
      batchCode: null,
      quantityKg: "5",
      unitPrice: "100",
      totalPrice: "500",
      product: { id: "p1", name: "Test Apple", variety: "ROYAL_DELICIOUS" },
    },
  ],
};
