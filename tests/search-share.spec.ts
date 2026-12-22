import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test, expect, Page } from "@playwright/test";
import { fillDetails, signInAs } from "./helpers";

// What search engines and shared links read, the orchard photos, and when Razorpay's script loads.

const SITE = "https://chopalorchard.com";
const PUBLIC_PAGES = [
  "/",
  "/track",
  "/contact",
  "/shipping",
  "/refund",
  "/privacy",
  "/terms",
  "/checkout/success?orderId=none",
  "/apples/sample-in-season",
  "/no-such-page",
];

const head = (page: Page) =>
  page.evaluate(() => {
    const read = (selector: string) => document.querySelector(selector)?.getAttribute("content") ?? null;
    return {
      title: document.title,
      description: read('meta[name="description"]'),
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
      robots: read('meta[name="robots"]'),
      ogTitle: read('meta[property="og:title"]'),
      ogDescription: read('meta[property="og:description"]'),
      ogUrl: read('meta[property="og:url"]'),
      ogSite: read('meta[property="og:site_name"]'),
      ogImage: read('meta[property="og:image"]'),
      card: read('meta[name="twitter:card"]'),
      twitterTitle: read('meta[name="twitter:title"]'),
      twitterDescription: read('meta[name="twitter:description"]'),
      twitterImage: read('meta[name="twitter:image"]'),
    };
  });

const structuredData = async (page: Page) =>
  (await page.locator('script[type="application/ld+json"]').allTextContents()).map((text) => JSON.parse(text));
const ofType = async (page: Page, type: string) => (await structuredData(page)).find((data) => data["@type"] === type);

test.beforeEach(async ({ page }) => {
  await page.route("**/api/weather", (route) => route.fulfill({ status: 503, json: {} }));
  await page.route("https://images.example.test/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })
  );
});

test("every public page has its own search and sharing details", async ({ page }) => {
  const seen = { title: new Set(), description: new Set(), canonical: new Set() };
  for (const path of PUBLIC_PAGES) {
    await page.goto(path);
    const found = await head(page);
    const missing = path === "/no-such-page";

    for (const key of ["title", "description"] as const) {
      expect(found[key], `${path} ${key}`).toBeTruthy();
      seen[key].add(found[key]);
    }
    if (missing) {
      expect(found.canonical, path).toBeNull();
    } else {
      // The product photo comes from the database; every other page shares the site's own picture.
      const address = path.split("?")[0];
      expect(found.canonical, path).toBe(address === "/" ? SITE : `${SITE}${address}`);
      expect(found.ogUrl, path).toBe(found.canonical);
      seen.canonical.add(found.canonical);
    }

    expect(found.ogSite, path).toBe("Chopal Apple Orchard");
    expect(found.title, path).toContain(found.ogTitle!);
    expect(found.ogDescription, path).toBe(found.description);
    expect(found.card, path).toBe("summary_large_image");
    expect(found.twitterTitle, path).toBe(found.ogTitle);
    expect(found.twitterDescription, path).toBe(found.description);
    expect(found.twitterImage, path).toBe(found.ogImage);
    expect(found.ogImage, path).toMatch(
      path.startsWith("/apples/")
        ? /^https:\/\/images\.example\.test\/sample\.svg$/
        : /^https:\/\/chopalorchard\.com\/opengraph-image(\?|$)/
    );
    expect(/noindex/.test(found.robots ?? ""), `${path} noindex`).toBe(missing || path.startsWith("/checkout"));
  }
  expect(seen.title.size).toBe(PUBLIC_PAGES.length);
  expect(seen.description.size).toBe(PUBLIC_PAGES.length);
  expect(seen.canonical.size).toBe(PUBLIC_PAGES.length - 1);

  // An apple with no photo of its own falls back to the site's picture.
  await page.goto("/apples/sample-sold-out");
  expect((await head(page)).ogImage).toMatch(/\/opengraph-image(\?|$)/);
});

test("the share picture is a 1200 by 630 PNG", async ({ page, request }) => {
  await page.goto("/");
  const { pathname, search } = new URL((await head(page)).ogImage!);
  for (const address of [`${pathname}${search}`, "/opengraph-image"]) {
    const response = await request.get(address);
    expect(response.status(), address).toBe(200);
    expect(response.headers()["content-type"], address).toBe("image/png");
    const png = await response.body();
    // Width and height, from the PNG's first block.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], address).toEqual([1200, 630]);
  }
});

test("admin pages have their own titles and are not indexed", async ({ page, context }) => {
  await signInAs(context);
  const appDir = join(__dirname, "..", "app", "admin");
  const folders = readdirSync(appDir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const paths = [...folders.map((entry) => `/admin/${entry.name}`), "/admin/orders/none/slip"];
  const titles = new Set<string>();
  for (const path of paths) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(/^[^|]+ \| Admin$/);
    titles.add(await page.title());
    expect((await head(page)).robots, path).toContain("noindex");
  }
  expect(titles.size).toBe(paths.length);
});

test("structured data states the shop, the site and the way to an apple", async ({ page }) => {
  await page.goto("/");
  expect(await ofType(page, "Organization")).toMatchObject({
    url: SITE,
    telephone: "+917626998813",
    address: { postalCode: "171211", addressRegion: "Himachal Pradesh" },
  });
  expect(await ofType(page, "WebSite")).toMatchObject({ name: "Chopal Apple Orchard", url: SITE });
  expect(JSON.stringify(await structuredData(page))).not.toMatch(/sameAs|rating|review/i);

  await page.goto("/apples/sample-in-season");
  const trail = await ofType(page, "BreadcrumbList");
  expect(trail.itemListElement.map((entry: any) => [entry.position, entry.name, entry.item])).toEqual([
    [1, "Chopal Apple Orchard", SITE],
    [2, "Sample Apple", `${SITE}/apples/sample-in-season`],
  ]);
});

test("a rating is stated only once a review is approved", async ({ page, context }) => {
  const key = randomUUID().slice(0, 13);
  const path = `/apples/review-${key}`;
  await signInAs(context);
  const sent = await context.request.post("/api/reviews", {
    headers: { "x-real-ip": key },
    data: {
      productSlug: `review-${key}`,
      orderNumber: `REVIEW-${key.toUpperCase()}`,
      phone: "9000000000",
      rating: 4,
      body: `Sample review ${key}`,
    },
  });
  expect(sent.status()).toBe(201);

  await page.goto(path);
  const waiting = await ofType(page, "Product");
  expect(waiting.aggregateRating).toBeUndefined();

  const { items } = await (await context.request.get("/api/admin/reviews?show=off")).json();
  const { id } = items.find((item: any) => item.product.slug === `review-${key}`);
  expect((await context.request.patch(`/api/admin/reviews/${id}`, { data: { isFeatured: true } })).ok()).toBe(true);

  await page.reload();
  const data = await ofType(page, "Product");
  expect(data.aggregateRating).toMatchObject({ "@type": "AggregateRating", ratingValue: 4, reviewCount: 1 });
  // Reviewers have no names to give as authors.
  expect(data.review).toBeUndefined();

  await context.request.delete(`/api/admin/reviews/${id}`);
});

test("an apple whose reviews cannot be read still has its structured data", async ({ page }) => {
  await page.goto("/apples/sample-reviews-down");
  const data = await ofType(page, "Product");
  expect(data.sku).toBe("sample-reviews-down");
  expect(data.aggregateRating).toBeUndefined();
});

test("our own resized photos are shown, with their credits", async ({ page, request }) => {
  await page.goto("/");
  const hero = page.locator('img[src="/photos/kotgarh-orchard-800.webp"]');
  const tree = page.locator('img[src="/photos/apple-tree-800.webp"]');
  await expect(hero).toHaveAttribute("fetchpriority", "high");
  await expect(tree).toHaveAttribute("loading", "lazy");
  await expect(page.locator('link[rel="preload"][as="image"][imagesrcset*="kotgarh-orchard"]')).toHaveCount(1);
  await tree.scrollIntoViewIfNeeded();
  for (const photo of [hero, tree]) {
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    for (const entry of (await photo.getAttribute("srcset"))!.split(", ")) {
      const response = await request.get(entry.split(" ")[0]);
      expect(response.headers()["content-type"], entry).toBe("image/webp");
    }
  }
  for (const licence of ["CC BY 2.0", "CC BY-SA 4.0"]) {
    const credit = page.locator("p").filter({ has: page.getByRole("link", { name: licence, exact: true }) });
    await expect(credit).toContainText("resized");
    await expect(credit.getByRole("link", { name: /Photo/i })).toHaveAttribute("href", /commons\.wikimedia\.org/);
  }
});

// Razorpay's script: only where someone can pay. A stand-in answers for it, so no payment can happen.

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
const STAND_IN = `window.Razorpay = class {
  constructor(options) { this.options = options; }
  on() {}
  open() { this.options.handler({ razorpay_order_id: "order_test", razorpay_payment_id: "pay_test", razorpay_signature: "00" }); }
};`;

/** `failures` requests for the script fail before one is answered. */
async function stubRazorpay(page: Page, failures = 0) {
  const seen = { scripts: 0, orders: 0 };
  await page.route(SCRIPT, (route) => {
    seen.scripts += 1;
    return seen.scripts > failures
      ? route.fulfill({ contentType: "text/javascript", body: STAND_IN })
      : route.abort();
  });
  await page.route("**/api/payment/create-order", (route) => {
    seen.orders += 1;
    return route.fulfill({
      json: { razorpayOrderId: "order_test", dbOrderId: "db_test", amount: 100000, keyId: "rzp_test_fake" },
    });
  });
  await page.route("**/api/payment/verify", (route) => route.fulfill({ json: { success: true, orderId: "db_test" } }));
  await page.route("**/api/orders/db_test", (route) => route.fulfill({ status: 404, json: {} }));
  return seen;
}

const scriptTag = (page: Page) => page.locator(`script[src="${SCRIPT}"]`);
const PAID = /\/checkout\/success\?orderId=db_test/;

async function chooseAndFill(page: Page) {
  await page.getByRole("button", { name: /5 kg box/ }).first().click();
  await fillDetails(page);
}

const pay = (page: Page) => page.locator("#checkout").getByRole("button", { name: /^Pay / }).click();

test("Razorpay's script loads only with the delivery form, and paying works after moving between pages", async ({
  page,
}) => {
  const seen = await stubRazorpay(page);
  await page.goto("/");
  await expect(page.locator("#our-apples article").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(scriptTag(page)).toHaveCount(0);
  expect(seen.scripts).toBe(0);

  // Without a reload: to an apple, back with the browser's button, and forward again.
  await page.getByRole("link", { name: "See details of Sample Apple", exact: true }).click();
  await expect(page).toHaveURL(/\/apples\/sample-in-season$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sample Apple");
  await page.goBack();
  await expect(page.locator("#our-apples article").first()).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sample Apple");
  expect(seen.scripts).toBe(0);

  await chooseAndFill(page);
  await expect(scriptTag(page)).toHaveCount(1);
  await pay(page);
  await expect(page).toHaveURL(PAID);
  expect(seen).toEqual({ scripts: 1, orders: 1 });
});

test("a Razorpay script that failed to load is fetched again on Pay", async ({ page }) => {
  const seen = await stubRazorpay(page, 1);
  await page.goto("/apples/sample-in-season");
  await chooseAndFill(page);
  await expect.poll(() => seen.scripts).toBe(1);
  await expect(scriptTag(page)).toHaveCount(0);

  await pay(page);
  await expect(page).toHaveURL(PAID);
  expect(seen).toEqual({ scripts: 2, orders: 1 });
});

test("with Razorpay unreachable, no order is started and the page says so", async ({ page }) => {
  const seen = await stubRazorpay(page, 99);
  await page.goto("/apples/sample-in-season");
  await chooseAndFill(page);
  await pay(page);
  await expect(page.locator("#checkout").getByRole("alert")).toContainText("Payment has not loaded yet");
  await expect(page.locator("#checkout").getByRole("button", { name: /^Pay / })).toBeEnabled();
  expect(seen.orders).toBe(0);
});
