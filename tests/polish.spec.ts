import { test, expect, Page } from "@playwright/test";
import { stubPayment } from "./helpers";

// Success page, loading and error states and small-screen checks. APIs are stubbed.

const NUMBER = "CHP-ORD-1-SAMPLE";
const LONG_NAME = "Sample Apple With AnExtraordinarilyLongUnbrokenProductNameForLayoutTesting";

const order = {
  orderNumber: NUMBER,
  status: "PENDING",
  paymentStatus: "PENDING",
  total: "1200",
  deliveryDate: null,
  items: [{ quantityKg: "10", product: { name: LONG_NAME } }],
};
const paid = { ...order, status: "PROCESSING", paymentStatus: "COMPLETED" };

const product = {
  id: "p1",
  slug: "test-apple",
  name: LONG_NAME,
  tagline: "Test only",
  description: "Test only",
  pricePerKg: 100,
  comparePrice: null,
  stockKg: 100,
  isAvailable: true,
  isPreOrder: false,
  preOrderOpens: null,
  preOrderCloses: null,
  harvestStart: null,
  harvestEnd: null,
  images: ["https://images.example.test/broken.jpg"],
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/weather", (route) => route.fulfill({ status: 503, json: {} }));
  await page.route("**/api/products", (route) => route.fulfill({ json: [product] }));
  await page.route("https://images.example.test/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("https://checkout.razorpay.com/**", (route) => route.abort());
});

/** Answers the order API with whatever `reply` currently says, and counts the requests. */
async function stubOrder(page: Page, first: object) {
  const api = { calls: 0, reply: first as object | null };
  await page.route("**/api/orders/s1", (route) => {
    api.calls += 1;
    return api.reply
      ? route.fulfill({ json: { order: api.reply } })
      : route.fulfill({ status: 500, json: {} });
  });
  return api;
}

const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("the order number can be copied and the order tracked", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void ((window as any).copied = text) },
    });
  });
  await stubOrder(page, paid);
  await page.goto("/checkout/success?orderId=s1");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  await page.getByRole("button", { name: "Copy order number" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => (window as any).copied)).toBe(NUMBER);

  await page.getByRole("link", { name: "Track this order" }).click();
  await expect(page).toHaveURL(`/track?order=${NUMBER}`);
  await expect(page.getByLabel("Order number")).toHaveValue(NUMBER);
  await expect(page.getByLabel("Phone number")).toHaveValue("");
});

test("a refused clipboard says how to copy by hand", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("refused")) },
    });
  });
  await stubOrder(page, paid);
  await page.goto("/checkout/success?orderId=s1");
  await page.getByRole("button", { name: "Copy order number" }).click();
  await expect(page.getByText("Could not copy. Select the number above.")).toBeVisible();
});

test("the track page fills the order number from a link", async ({ page }) => {
  await page.goto(`/track?order=${NUMBER}`);
  await expect(page.getByLabel("Order number")).toHaveValue(NUMBER);
  await expect(page).toHaveTitle("Track my order | Chopal Apple Orchard");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/track$/);
});

test("an unpaid order is checked until it is paid", async ({ page }) => {
  await page.clock.install();
  const api = await stubOrder(page, order);
  await page.goto("/checkout/success?orderId=s1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirming your payment");

  // A request is counted when it starts, and the page skips a tick while a check is running.
  // So each step waits until the page shows it has handled the answer before moving the clock.
  api.reply = { ...order, total: "1201" };
  await page.clock.runFor(10_000);
  await expect(page.getByText("₹1,201")).toBeVisible();
  expect(api.calls).toBe(2);

  // A failed check keeps the order on screen, so its only sign is the logged error.
  api.reply = null;
  const logged = page.waitForEvent("console", (message) => message.text().includes("[CUSTOMER_ORDER_FETCH_ERROR]"));
  await page.clock.runFor(10_000);
  await logged;
  expect(api.calls).toBe(3);
  await expect(page.getByText(NUMBER)).toBeVisible();

  api.reply = paid;
  await page.clock.runFor(10_000);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you, your order is in");
  await page.clock.runFor(10 * 60_000);
  expect(api.calls).toBe(4);
  await expect(page.getByText("still not confirmed")).toHaveCount(0);

  // Coming back to the tab checks once more.
  await comeBack(page);
  await expect.poll(() => api.calls).toBe(5);
});

test("after a few minutes unconfirmed, checks slow down and help is shown", async ({ page }) => {
  await page.clock.install();
  const api = await stubOrder(page, order);
  await page.goto("/checkout/success?orderId=s1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirming your payment");

  // The jump also starts one check. A new total shows when its answer has been handled.
  api.reply = { ...order, total: "1201" };
  await page.clock.fastForward(3 * 60_000);
  await expect(page.getByText("₹1,201")).toBeVisible();
  await expect(page.getByText("Your payment is still not confirmed.", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Get help on WhatsApp" })).toHaveCount(1);
  await expect(page.locator("main")).not.toContainText(/try paying|pay again(?<!Do not pay again)/i);

  // Now once a minute, not every ten seconds. The clock moves in short steps:
  // one long jump would time out a request before the stub could answer it.
  const before = api.calls;
  await page.clock.runFor(45_000);
  expect(api.calls).toBe(before);
  await page.clock.runFor(15_000);
  await expect.poll(() => api.calls).toBe(before + 1);
});

test("a timed check does not hide delivery details already shown", async ({ page }) => {
  await page.clock.install();
  const api = await stubOrder(page, order);
  await page.route("**/api/orders/s1/details", (route) =>
    route.fulfill({
      json: {
        shippingName: "Test Buyer",
        shippingAddress: "1 Test Road",
        shippingCity: "Testville",
        shippingState: "Test State",
        shippingPincode: "110001",
        shippingPhone: "9000000000",
        guestEmail: "buyer@example.test",
        trackingNumber: "SAMPLE-TRACK",
        trackingUrl: "https://courier.example/1",
      },
    })
  );
  await page.goto("/checkout/success?orderId=s1");
  await page.getByLabel("Phone number used for the order").fill("9000000000");
  await page.getByRole("button", { name: "Show delivery details" }).click();
  await expect(page.getByRole("heading", { name: "Delivery details" })).toBeFocused();

  api.reply = paid;
  await page.clock.runFor(10_000);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you, your order is in");
  await expect(page.locator("address")).toContainText("1 Test Road");
  await expect(page.getByText("Tracking number: SAMPLE-TRACK")).toBeVisible();
  await expect(page.getByRole("link", { name: "Track shipment" })).toHaveAttribute("href", "https://courier.example/1");
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("a second check does not start while one is running", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/orders/s1", () => {
    calls += 1; // Never answered.
  });
  await page.goto("/checkout/success?orderId=s1");
  await expect.poll(() => calls).toBe(1);
  await comeBack(page);
  await comeBack(page);
  await page.waitForTimeout(200);
  expect(calls).toBe(1);
});

test("choosing a box moves to the delivery heading", async ({ page }) => {
  await stubPayment(page);
  await page.goto("/");
  await page.getByRole("button", { name: /10 kg box/ }).click();
  await expect(page.getByRole("heading", { name: "Delivery details" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Delivery details" })).toBeInViewport();
});

test("a photo that cannot load says so, on cards and product pages", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#our-apples article").getByText("Photo not available")).toBeVisible();
  // This page is rendered on the server, so the photo can fail before the page is ready.
  await page.goto("/apples/sample-in-season");
  await expect(page.locator("main").getByText("Photo not available")).toBeVisible();
});

test("a link to a section still lands on it after the apples load", async ({ page }) => {
  const apples = Array.from({ length: 4 }, (_, i) => ({ ...product, id: `p${i}`, slug: `apple-${i}`, images: [] }));
  await page.route("**/api/products", async (route) => {
    await new Promise((done) => setTimeout(done, 800));
    await route.fulfill({ json: apples });
  });
  await page.goto("/apples/sample-in-season");
  // Not every browser keeps the place by itself when content above grows.
  await page.addStyleTag({ content: "* { overflow-anchor: none !important }" });
  await page.getByRole("link", { name: "Trace your box" }).click();
  await expect(page.locator("#our-apples article")).toHaveCount(4);
  const top = () => page.locator("#traceability").evaluate((node) => Math.round(node.getBoundingClientRect().top));
  await expect.poll(top).toBeGreaterThanOrEqual(60);
  await expect.poll(top).toBeLessThanOrEqual(100);
});

test("sent forms take focus", async ({ page }) => {
  await page.route("**/api/bookings", (route) => route.fulfill({ json: { bookingNumber: "CHP-TOUR-SAMPLE" } }));
  await page.route("**/api/b2b", (route) => route.fulfill({ status: 429, json: { error: "Too many requests." } }));
  await page.goto("/");

  const wholesale = page.locator("#b2b");
  for (const [label, value] of [
    ["Company name", "Sample Traders"],
    ["Your name", "Test Buyer"],
    ["Email", "buyer@example.com"],
    ["Phone", "9000000000"],
    ["Apples per year (kg)", "500"],
    ["Delivery city", "Testville"],
    ["Delivery state", "Test State"],
    ["Pincode", "110001"],
  ]) {
    await wholesale.getByLabel(label, { exact: true }).fill(value);
  }
  await wholesale.getByRole("button", { name: "Send enquiry" }).click();
  await expect(wholesale.getByRole("checkbox").first()).toBeFocused();
  await wholesale.getByRole("checkbox").first().check();
  await wholesale.getByRole("button", { name: "Send enquiry" }).click();
  await expect(wholesale.getByRole("alert")).toHaveText("Too many requests.");

  const tour = page.locator("#visit-us");
  await tour.getByLabel("Full name").fill("Test Buyer");
  await tour.getByLabel("Phone number").fill("9000000000");
  await tour.getByLabel("Email address").fill("buyer@example.com");
  await tour.getByLabel("Visit date").fill("2099-01-01");
  await tour.getByRole("button", { name: "Request visit" }).click();
  await expect(tour.getByRole("group", { name: "Request received" })).toBeFocused();
});

test("public pages do not scroll sideways at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await stubOrder(page, order);
  for (const path of [
    "/",
    "/apples/sample-in-season",
    "/apples/sample-script-text",
    "/checkout/success?orderId=s1",
    `/track?order=CHP-ORD-1790000000000-SAMPLE`,
    "/contact",
    "/shipping",
    "/refund",
    "/privacy",
    "/terms",
    "/no-such-page",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await sideways(page), path).toBeLessThanOrEqual(0);
  }

  // The open menu, and checkout with errors for a long product name.
  await page.goto("/");
  // The card hides anything wider than itself, so check the name wraps.
  const clipped = await page.locator("article h3 a").evaluate((link) => link.scrollWidth - link.parentElement!.clientWidth);
  expect(clipped, "card name").toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Menu" }).click();
  expect(await sideways(page), "menu").toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Menu" }).click();
  await stubPayment(page);
  await page.reload();
  await page.getByRole("button", { name: /5 kg box/ }).click();
  await page.locator("#checkout").getByRole("button", { name: /^Pay / }).click();
  await expect(page.getByText("Please fix the fields marked above.")).toBeVisible();
  expect(await sideways(page), "checkout").toBeLessThanOrEqual(0);
});
