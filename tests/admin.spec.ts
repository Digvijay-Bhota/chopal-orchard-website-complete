import { test, expect, BrowserContext, Page } from "@playwright/test";
import { signInAs } from "./helpers";

// The admin pages are real; their APIs are stubbed, so no database is needed.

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

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

/** A tiny list of products that the stubbed API changes like the real one. */
async function stubProducts(page: Page) {
  const list: any[] = [product("first", "First Apple", 100), product("second", "Second Apple", 40)];
  const sent: any[] = [];
  const reply = { heldKg: 0 };
  await page.route("**/api/products", (route) => {
    const method = route.request().method();
    if (method === "GET") return route.fulfill({ json: list });
    const body = route.request().postDataJSON();
    sent.push({ method, ...body });
    if (method === "DELETE") {
      return route.fulfill({
        status: 409,
        json: { error: "This product has orders, batches or reviews, so it cannot be deleted." },
      });
    }
    if (body.slug === "first" && body.id !== "first") {
      return route.fulfill({
        status: 409,
        json: { error: 'The slug "first" is already used by another product. Choose a different one.', field: "slug" },
      });
    }
    if (method === "PUT") Object.assign(list.find((item) => item.id === body.id), body);
    return route.fulfill({ json: { name: body.name ?? "Saved" } });
  });
  await page.route("**/api/admin/products/*/stock", (route) => {
    const body = route.request().postDataJSON();
    sent.push({ method: route.request().method(), url: new URL(route.request().url()).pathname, ...body });
    list[0].stockKg += body.changeKg;
    return route.fulfill({ json: { stockKg: list[0].stockKg, heldKg: reply.heldKg } });
  });
  return { sent, reply };
}

const card = (page: Page, name: string) => page.locator("article", { hasText: name });
const editButton = (page: Page, name: string) => card(page, name).getByRole("button", { name: "Edit" });

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function openProducts(page: Page, context: BrowserContext) {
  await signInAs(context);
  const stubbed = await stubProducts(page);
  await page.goto("/admin/products");
  await expect(card(page, "First Apple")).toBeVisible();
  return stubbed;
}

test("editing a product never sends stock or availability", async ({ page, context }) => {
  const { sent } = await openProducts(page, context);

  await editButton(page, "First Apple").click();
  const form = page.locator("#edit-product");
  await expect(form.getByLabel(/stock in kg/i)).toHaveCount(0);
  await form.getByLabel(/price per kg/i).fill("120");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ method: "PUT", id: "first", pricePerKg: 120 });
  for (const key of ["stockKg", "isAvailable", "images"]) expect(sent[0]).not.toHaveProperty(key);
});

test("switching products reloads the edit form", async ({ page, context }) => {
  await openProducts(page, context);

  await editButton(page, "First Apple").click();
  await editButton(page, "Second Apple").click();
  await expect(page.locator("#edit-product").getByLabel(/product name/i)).toHaveValue("Second Apple");
});

test("on and off sends only the availability", async ({ page, context }) => {
  const { sent } = await openProducts(page, context);

  await page.getByRole("button", { name: "Turn off First Apple" }).click();
  await expect(card(page, "First Apple").getByText("Unavailable")).toBeVisible();
  await page.getByRole("button", { name: "Turn on First Apple" }).click();
  await expect(page.getByRole("button", { name: "Turn off First Apple" })).toBeVisible();
  expect(sent).toEqual([
    { method: "PUT", id: "first", isAvailable: false },
    { method: "PUT", id: "first", isAvailable: true },
  ]);
});

test("stock is adjusted by an amount, with a preview and a warning", async ({ page, context }) => {
  const { sent, reply } = await openProducts(page, context);
  reply.heldKg = 90;
  const first = card(page, "First Apple");

  await first.getByRole("button", { name: "Adjust stock" }).click();
  await first.getByLabel("Remove").check();
  await first.getByLabel("Amount in kg").fill("20");
  await expect(first.getByText("100 kg → 80 kg")).toBeVisible();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await first.getByRole("button", { name: "Save stock" }).dblclick();

  await expect(first.getByText("80 kg in stock")).toBeVisible();
  await expect(first.getByText(/Unpaid orders are holding 90 kg/)).toBeVisible();
  await expect(first.getByLabel("Amount in kg")).toHaveCount(0);
  expect(sent).toEqual([{ method: "PATCH", url: "/api/admin/products/first/stock", changeKg: -20 }]);
});

test("a used slug is shown under the field and typed values stay", async ({ page, context }) => {
  const { sent } = await openProducts(page, context);

  await page.getByText("Add a product").click();
  const form = page.locator("details");
  await form.getByLabel("Product name").fill("First!");
  await expect(form.getByLabel(/slug/i)).toHaveValue("first");
  await form.getByLabel("Variety").selectOption("FUJI");
  await form.getByLabel("Tagline").fill("Typed tagline");
  await form.getByLabel("Short description").fill("Typed short");
  await form.getByLabel("Full description").fill("Typed full");
  await form.getByLabel(/price per kg/i).fill("100");
  await form.getByLabel("Stock in kg").fill("10");
  await form.getByRole("button", { name: "Create product" }).click();

  const slug = form.getByLabel(/slug/i);
  await expect(slug).toBeFocused();
  await expect(slug).toHaveAccessibleDescription(/"first" is already used/);
  await expect(form.getByLabel("Tagline")).toHaveValue("Typed tagline");
  await expect(form.getByLabel("Product name")).toHaveValue("First!");

  // Once typed, the slug no longer follows the name.
  await slug.fill("first-2");
  await form.getByLabel("Product name").fill("Another name");
  await expect(slug).toHaveValue("first-2");
  await form.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByText('Product "Another name" created successfully.')).toBeVisible();
  expect(sent[1]).toMatchObject({ method: "POST", slug: "first-2", stockKg: 10 });
});

test("changing a slug warns about old links", async ({ page, context }) => {
  await openProducts(page, context);

  await editButton(page, "First Apple").click();
  const form = page.locator("#edit-product");
  await form.getByLabel(/slug/i).fill("renamed");
  await expect(form.getByText("Old links to this product will stop working.")).toBeVisible();
});

test("a refused delete offers turning the product off", async ({ page, context }) => {
  const { sent } = await openProducts(page, context);
  page.on("dialog", (dialog) => dialog.accept());
  const first = card(page, "First Apple");

  await first.getByRole("button", { name: "Delete" }).click();
  await expect(first.getByRole("alert")).toContainText("cannot be deleted");
  await first.getByRole("button", { name: "Turn off instead" }).click();
  await expect(first.getByText("Unavailable")).toBeVisible();
  await expect(first.getByText(/cannot be deleted/)).toHaveCount(0);
  expect(sent[1]).toEqual({ method: "PUT", id: "first", isAvailable: false });
});

test("the photo link is previewed, only over https", async ({ page, context }) => {
  const requested: string[] = [];
  await page.route(/images\.example\.test/, (route) => {
    requested.push(route.request().url());
    return route.request().url().endsWith("ok.png")
      ? route.fulfill({ contentType: "image/png", body: PNG })
      : route.fulfill({ status: 404, body: "" });
  });
  await openProducts(page, context);
  await editButton(page, "First Apple").click();
  const form = page.locator("#edit-product");
  const link = form.getByLabel(/photo link/i);
  const preview = form.getByRole("img", { name: "Photo preview" });

  await link.fill("http://images.example.test/plain.png");
  await expect(form.getByText("A preview shows for links that start with https://")).toBeVisible();

  await link.fill("https://images.example.test/ok.png");
  await expect(preview).toBeVisible();

  await link.fill("https://images.example.test/missing.png");
  await expect(form.getByText("This photo could not be loaded. Check the link.")).toBeVisible();
  await expect(preview).toHaveCount(0);
  expect(requested.filter((url) => url.startsWith("http://"))).toEqual([]);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("orders can be opened and closed", async ({ page, context }) => {
  await signInAs(context);
  // A regex, because the glob "**/api/orders" would not match a URL with filters in it.
  await page.route(/\/api\/orders(\?.*)?$/, (route) =>
    route.fulfill({ json: { orders: [order], total: 1, page: 1, pageSize: 20 } })
  );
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
