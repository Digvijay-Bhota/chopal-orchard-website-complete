import { test, expect, Page } from "@playwright/test";
import { fillDetails, stubPayment } from "./helpers";

// Product pages are rendered on the server, from the made-up products in fake-prisma.cjs.

test.beforeEach(async ({ page }) => {
  await page.route("**/api/weather", (route) => route.fulfill({ status: 503, json: {} }));
  await page.route("https://images.example.test/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })
  );
});

const structuredData = async (page: Page) =>
  (await page.locator('script[type="application/ld+json"]').allTextContents())
    .map((text) => JSON.parse(text))
    .find((data) => data["@type"] === "Product");

const boxButtons = (page: Page) => page.getByRole("button", { name: /kg box/ });

test("a product page has its title, address and structured data", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/apples/sample-in-season");

  await expect(page).toHaveTitle("Sample Apple | Chopal Apple Orchard");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://chopal.pahadiroots.com.de/apples/sample-in-season"
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://images.example.test/sample.svg"
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sample Apple");
  await expect(page.getByText("Harvest: 1 Jan 2020 to 31 Dec 2099")).toBeVisible();
  await expect(page.locator("main s")).toHaveText("₹150");

  const data = await structuredData(page);
  expect(data.sku).toBe("sample-in-season");
  expect(data.offers.map((offer: any) => [offer.name, offer.price, offer.priceCurrency, offer.availability])).toEqual([
    ["5 kg box", 600, "INR", "https://schema.org/InStock"],
    ["10 kg box", 1200, "INR", "https://schema.org/InStock"],
  ]);
  expect(JSON.stringify(data)).not.toMatch(/rating|review|brand/i);
  expect(errors).toEqual([]);
});

test("a box larger than the stock is out of stock", async ({ page }) => {
  await page.goto("/apples/sample-low-stock");
  await expect(page.getByRole("button", { name: /5 kg box/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: /10 kg box/ })).toBeDisabled();
  // A "was" price lower than the price is not shown.
  await expect(page.locator("main s")).toHaveCount(0);
  const { offers } = await structuredData(page);
  expect(offers.map((offer: any) => offer.availability)).toEqual([
    "https://schema.org/InStock",
    "https://schema.org/OutOfStock",
  ]);
});

test("apples that cannot be ordered have no box buttons", async ({ page }) => {
  for (const [slug, label] of [
    ["sample-off", "Not available"],
    ["sample-sold-out", "Sold out"],
    ["sample-closed", "Season closed"],
  ]) {
    await page.goto(`/apples/${slug}`);
    await expect(page.locator("main").getByText(label, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ask on WhatsApp" })).toBeVisible();
    await expect(boxButtons(page)).toHaveCount(0);
    const { offers } = await structuredData(page);
    for (const offer of offers) expect(offer.availability).toBe("https://schema.org/OutOfStock");
  }
});

test("database text that looks like a script is only shown as text", async ({ page }) => {
  await page.goto("/apples/sample-script-text");
  await expect(page.getByText("Sample </script><script>window.injected = true</script> text")).toBeVisible();
  expect((await structuredData(page)).description).toContain("</script><script>");
  expect(await page.evaluate(() => (window as any).injected)).toBeUndefined();
});

test("an unknown apple is a real 404", async ({ page }) => {
  for (const slug of ["no-such-apple", "Not_A_Slug"]) {
    const response = await page.goto(`/apples/${slug}`);
    expect(response?.status(), slug).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  }
});

test("a database failure shows the error page, not a 404", async ({ page }) => {
  const response = await page.goto("/apples/sample-database-down");
  expect(response?.status()).toBe(500);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Something went wrong");
});

test("choose a box on the product page and pay", async ({ page }) => {
  const sent = await stubPayment(page);
  await page.route("**/api/payment/verify", (route) => route.fulfill({ json: { success: true, orderId: "db_test" } }));
  await page.route("**/api/orders/db_test", (route) => route.fulfill({ status: 404, json: {} }));

  await page.goto("/apples/sample-in-season");
  await expect(page.locator("#checkout")).toHaveCount(0);
  await page.getByRole("button", { name: /10 kg box/ }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: "Pay ₹1,600" }).click();

  await expect(page).toHaveURL(/\/checkout\/success\?orderId=db_test/);
  expect(sent[0]).toMatchObject({ productSlug: "sample-in-season", quantityKg: 10 });
});

test("the shop cards link to the product page", async ({ page }) => {
  await page.goto("/");
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "Sample Apple", exact: true }) });
  await expect(card.getByRole("link", { name: "Sample Apple", exact: true })).toHaveAttribute(
    "href",
    "/apples/sample-in-season"
  );
  await card.getByRole("link", { name: "See details of Sample Apple", exact: true }).click();
  await expect(page).toHaveURL(/\/apples\/sample-in-season$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sample Apple");
});

test("the sitemap lists apples that are on sale", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("<loc>https://chopal.pahadiroots.com.de/apples/sample-in-season</loc>");
  expect(xml).toContain("<loc>https://chopal.pahadiroots.com.de/track</loc>");
  expect(xml).not.toContain("sample-off");
});

test("product pages fit a narrow phone and have one main heading", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const slug of ["sample-in-season", "sample-closed", "sample-script-text"]) {
    await page.goto(`/apples/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    if (slug === "sample-in-season") await page.getByRole("button", { name: /5 kg box/ }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow, `${slug} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});
