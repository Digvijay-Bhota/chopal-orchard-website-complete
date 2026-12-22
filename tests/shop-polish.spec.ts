import { randomUUID } from "node:crypto";
import { test, expect, Page } from "@playwright/test";

// Loading, slow and failed requests, small screens and large text on the public shop.

test.beforeEach(async ({ page }) => {
  await page.route("**/api/weather", (route) => route.fulfill({ status: 503, json: {} }));
  await page.route("https://images.example.test/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })
  );
  await page.route("https://checkout.razorpay.com/**", (route) => route.abort());
});

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const cards = (page: Page) => page.locator("#our-apples article");

test("the loading shapes are about as tall as the cards", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/products", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  const height = async (selector: string) => (await page.locator(selector).first().boundingBox())!.height;
  const loading = await height("#our-apples [data-skeleton]");
  release();
  await expect(cards(page).first()).toBeVisible();
  expect(Math.abs(loading - (await height("#our-apples article")))).toBeLessThan(60);
});

test("a failed shop list says what to do, and retrying keeps the keyboard's place", async ({ page }) => {
  let fail = true;
  await page.route("**/api/products", (route) => (fail ? route.abort() : route.continue()));
  await page.goto("/");
  const shop = page.locator("#our-apples");
  await expect(shop.getByRole("alert")).toContainText("Check your connection and try again");
  await expect(shop.getByRole("link", { name: "Ask on WhatsApp" })).toBeVisible();
  fail = false;
  await shop.getByRole("button", { name: "Try again" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Our apples" })).toBeFocused();
  await expect(cards(page).first()).toBeVisible();
});

test("a shop list that never answers ends with a way to retry", async ({ page }) => {
  await page.clock.install();
  let calls = 0;
  await page.route("**/api/products", () => {
    calls += 1; // Never answered.
  });
  await page.goto("/");
  await expect.poll(() => calls).toBeGreaterThan(0);
  await page.clock.fastForward(20_000);
  await expect(page.getByText("We could not load our apples.")).toBeVisible();
});

test("tracking and batch lookups that never answer keep what was typed", async ({ page }) => {
  await page.clock.install();
  let calls = 0;
  const never = () => {
    calls += 1;
  };
  await page.route("**/api/track", never);
  await page.route("**/api/traceability**", never);

  await page.goto("/track");
  await page.getByLabel("Order number").fill("CHP-ORD-1-SAMPLE");
  await page.getByLabel("Phone number").fill("9000000000");
  await page.getByRole("button", { name: "Check order" }).click();
  await expect.poll(() => calls).toBe(1);
  await page.clock.fastForward(20_000);
  await expect(page.locator("main").getByRole("alert")).toContainText("Could not reach the server.");
  await expect(page.getByLabel("Order number")).toHaveValue("CHP-ORD-1-SAMPLE");
  await expect(page.getByRole("button", { name: "Check order" })).toBeEnabled();

  await page.goto("/");
  const trace = page.locator("#traceability");
  await trace.getByLabel("Batch code").fill("sample-1");
  await trace.getByRole("button", { name: "Check" }).click();
  await expect.poll(() => calls).toBe(2);
  await page.clock.fastForward(20_000);
  await expect(trace.getByRole("alert")).toContainText("Could not reach the server.");
  await expect(trace.getByLabel("Batch code")).toHaveValue("sample-1");
});

test("a slow product link shows that it is working", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.goto("/", { waitUntil: "networkidle" });
  await page.route("**/apples/sample-in-season**", async (route) => {
    await held;
    await route.continue();
  });
  const link = cards(page).getByRole("link", { name: "See details of Sample Apple", exact: true });
  await link.click();
  await expect(link.locator("[data-pending=true]")).toBeVisible();
  release();
  await expect(page).toHaveURL(/\/apples\/sample-in-season$/);
});

test("Try again on the error page asks the server again", async ({ page }) => {
  const response = await page.goto(`/apples/sample-down-once-${randomUUID().slice(0, 8)}`);
  expect(response?.status()).toBe(500);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sample Apple Back Again");
});

test("failed request forms offer WhatsApp and keep what was typed", async ({ page }) => {
  await page.route("**/api/bookings", (route) => route.abort());
  await page.goto("/");
  const tour = page.locator("#visit-us");
  await tour.getByLabel("Full name").fill("Test Buyer");
  await tour.getByLabel("Phone number").fill("9000000000");
  await tour.getByLabel("Email address").fill("buyer@example.com");
  await tour.getByLabel("Visit date").fill("2099-01-01");
  await tour.getByRole("button", { name: "Request visit" }).click();
  await expect(tour.getByRole("alert")).toContainText("Check your connection");
  await expect(tour.getByRole("link", { name: "Get help on WhatsApp" })).toBeVisible();
  await expect(tour.getByLabel("Full name")).toHaveValue("Test Buyer");
});

test("the number of guests can be cleared and retyped", async ({ page }) => {
  let sent: any;
  await page.route("**/api/bookings", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ json: { bookingNumber: "CHP-TOUR-SAMPLE" } });
  });
  await page.goto("/");
  const tour = page.locator("#visit-us");
  const guests = tour.getByLabel("Guests");
  await guests.press("End");
  await guests.press("Backspace");
  await expect(guests).toHaveValue("");
  await guests.pressSequentially("3");
  await expect(guests).toHaveValue("3");
  await expect(tour.getByText("Total for 3: ₹1,500")).toBeVisible();

  await tour.getByLabel("Full name").fill("Test Buyer");
  await tour.getByLabel("Phone number").fill("9000000000");
  await tour.getByLabel("Email address").fill("buyer@example.com");
  await tour.getByLabel("Visit date").fill("2099-01-01");
  await tour.getByRole("button", { name: "Request visit" }).click();
  await expect(tour.getByRole("group", { name: "Request received" })).toBeVisible();
  expect(sent.guestsCount).toBe(3);
});

test("going back with the keyboard does not hide focus under the header", async ({ page }) => {
  await page.goto("/");
  await expect(cards(page).first()).toBeVisible();
  await page.getByRole("link", { name: "Looking for wholesale quantities?" }).focus();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Shift+Tab");
    // Scrolling is smooth, so wait for the focused element to clear the 64px header.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const element = document.activeElement!;
          return !!element.closest("header") || element.getBoundingClientRect().top >= 63;
        })
      )
      .toBe(true);
  }
});

test("very large text does not scroll sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const enlarge = () => page.addStyleTag({ content: "html { font-size: 32px }" });
  await page.goto("/");
  await enlarge();
  await expect(cards(page).first()).toBeVisible();
  await page.getByText("More details (optional)").click();
  expect(await sideways(page), "home").toBeLessThanOrEqual(0);
  // Cards and sections can clip, so check the controls are inside the screen too.
  const outside = await page
    .locator("#our-apples button, #traceability button, #b2b input, #b2b select")
    .evaluateAll((nodes) => nodes.filter((node) => node.getBoundingClientRect().right > innerWidth).length);
  expect(outside).toBe(0);

  await page.goto("/apples/sample-in-season");
  await enlarge();
  expect(await sideways(page), "product").toBeLessThanOrEqual(0);
});

test("narrow screens: rating targets, phone number and order number", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/apples/sample-in-season");
  await page.getByText("Write a review").click();
  for (const label of await page.getByRole("radiogroup").locator("label").all()) {
    expect((await label.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  }

  await page.goto("/contact");
  const phone = page.getByRole("link", { name: "+91 76269 98813" });
  expect(await phone.evaluate((link) => link.getClientRects().length)).toBe(1);

  const orderNumber = "CHP-ORD-1790000000000-SAMPLE";
  await page.route("**/api/orders/s1", (route) =>
    route.fulfill({
      json: {
        order: { orderNumber, status: "PROCESSING", paymentStatus: "COMPLETED", total: "600", items: [] },
      },
    })
  );
  await page.goto("/checkout/success?orderId=s1");
  // It wraps at a hyphen, not in the middle of a part.
  const lines = await page.getByText(orderNumber).evaluate((node) => {
    const range = document.createRange();
    range.setStart(node.firstChild!, node.textContent!.lastIndexOf("-") + 1);
    range.setEnd(node.firstChild!, node.textContent!.length);
    return range.getClientRects().length;
  });
  expect(lines).toBe(1);
});

test("header links are wide enough to tap", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the row of links is for large screens");
  await page.goto("/");
  for (const link of await page.getByRole("navigation", { name: "Main" }).getByRole("link").all()) {
    expect((await link.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  }
});
