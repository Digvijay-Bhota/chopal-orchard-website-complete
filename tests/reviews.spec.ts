import { randomUUID } from "node:crypto";
import { test, expect, APIRequestContext, Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Customer reviews, through the real pages and routes, with made-up paid orders (see fake-prisma.cjs).

/** A new apple and a paid order for it, with its own address for the limits. */
const newOrder = () => {
  const key = randomUUID().slice(0, 13);
  return { key, path: `/apples/review-${key}`, slug: `review-${key}`, number: `REVIEW-${key.toUpperCase()}` };
};

type Order = ReturnType<typeof newOrder>;

const send = (request: APIRequestContext, { key, slug, number }: Order, change: object = {}) =>
  request.post("/api/reviews", {
    headers: { "x-real-ip": key },
    data: { productSlug: slug, orderNumber: number, phone: "9000000000", rating: 4, body: `Sample review ${key}`, ...change },
  });

const reviews = (page: Page) => page.getByRole("region", { name: "Reviews" });
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const card = (page: Page, order: Order) => page.locator("article").filter({ hasText: order.key });

async function fillForm(page: Page, order: Order, text: string, phone = "9000000000") {
  await reviews(page).getByText("Write a review").click();
  await page.getByRole("radio", { name: "5 out of 5" }).check();
  await page.getByLabel("Title (optional)").fill("Sample title");
  await page.getByLabel("Your review").fill(text);
  await page.getByLabel("Order number").fill(order.number.toLowerCase());
  await page.getByLabel("Phone number").fill(phone);
  await page.getByRole("button", { name: "Send review" }).click();
}

test("a review shows only after approval, can be hidden and deleted", async ({ page, context }) => {
  const order = newOrder();
  const text = `<script>window.injected = true</script> ${order.key}\nSecond line`;
  await context.setExtraHTTPHeaders({ "x-real-ip": order.key });
  await signInAs(context);

  await page.goto(order.path);
  await expect(reviews(page)).toContainText("No reviews yet.");
  await expect(page.getByLabel("Your review")).toBeHidden();
  await fillForm(page, order, text);
  await expect(page.getByRole("group", { name: "Thank you for your review" })).toBeFocused();
  await expect(page.getByRole("group", { name: "Thank you for your review" })).toContainText("after we check it");

  await page.reload();
  await expect(reviews(page)).toContainText("No reviews yet.");

  const admin = await context.newPage();
  await admin.goto("/admin/reviews");
  const item = card(admin, order);
  await expect(item).toContainText("Not on the site");
  await expect(item).toContainText("Verified buyer");
  await expect(item).toContainText("5 out of 5");
  await item.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByText("Review is on the site.")).toBeVisible();
  await expect(item).toContainText("On the site");

  await page.reload();
  const shown = reviews(page).getByRole("listitem");
  await expect(shown).toContainText("5 out of 5");
  await expect(shown.getByRole("heading", { name: "Sample title" })).toBeVisible();
  await expect(shown).toContainText("<script>window.injected = true</script>");
  await expect(shown).toContainText("Second line");
  await expect(shown).toContainText("Verified buyer");
  await expect(reviews(page)).toContainText("5.0 out of 5 from 1 review");
  expect(await page.evaluate(() => (window as any).injected)).toBeUndefined();
  // Nothing about the order or the review's id reaches the browser.
  expect(await page.content()).not.toMatch(new RegExp(`${order.number}|9000000000|rv_[0-9a-f]{32}`));

  await item.getByRole("button", { name: "Hide" }).click();
  await expect(item).toContainText("Not on the site");
  await page.reload();
  await expect(reviews(page)).toContainText("No reviews yet.");

  // Hidden is still there, so the same buyer cannot send another.
  expect((await send(context.request, order)).status()).toBe(409);

  admin.once("dialog", (dialog) => dialog.dismiss());
  await item.getByRole("button", { name: "Delete" }).click();
  await expect(item).toBeVisible();
  admin.once("dialog", (dialog) => dialog.accept());
  await item.getByRole("button", { name: "Delete" }).click();
  await expect(admin.getByText("Review deleted.")).toBeVisible();
  await expect(item).toHaveCount(0);
  expect((await send(context.request, order)).status()).toBe(201);
});

test("a wrong phone and a second review are refused, and the text is kept", async ({ page, context }) => {
  const order = newOrder();
  await context.setExtraHTTPHeaders({ "x-real-ip": order.key });
  await page.goto(order.path);
  await fillForm(page, order, "Sample review text to keep", "9111111111");
  const error = reviews(page).getByRole("alert");
  await expect(error).toHaveText("We could not find a paid order for this apple with that order number and phone.");
  await expect(page.getByLabel("Your review")).toHaveValue("Sample review text to keep");

  expect((await send(context.request, order)).status()).toBe(201);
  await page.getByLabel("Phone number").fill("+91 90000 00000");
  await page.getByRole("button", { name: "Send review" }).click();
  await expect(error).toHaveText("You have already reviewed this apple for this order.");

  await page.route("**/api/reviews", (route) => route.abort());
  await page.getByRole("button", { name: "Send review" }).click();
  await expect(error).toContainText("Could not reach the server.");
  await expect(page.getByLabel("Your review")).toHaveValue("Sample review text to keep");
});

test("missing fields are marked and the first one gets focus", async ({ page }) => {
  await page.goto("/apples/sample-in-season");
  await reviews(page).getByText("Write a review").click();
  const sendButton = page.getByRole("button", { name: "Send review" });
  await sendButton.click();
  await expect(page.getByRole("radio", { name: "1 out of 5" })).toBeFocused();
  for (const message of ["Choose a rating from 1 to 5.", "Write 10 to 1000 characters.", "Enter your order number."]) {
    await expect(reviews(page).getByText(message)).toBeVisible();
  }
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "2 out of 5" })).toBeChecked();
  await sendButton.click();
  await expect(page.getByLabel("Your review")).toBeFocused();
});

test("tracking and reviews share the limit on guesses for one order", async ({ request }) => {
  const order = newOrder();
  for (let i = 0; i < 10; i++) {
    const response = await request.post("/api/track", {
      headers: { "x-real-ip": `${order.key}-track` },
      data: { orderNumber: order.number, phone: "9111111111" },
    });
    expect(response.status()).toBe(404);
  }
  expect((await send(request, order)).status()).toBe(429);
});

test("the apple can still be bought when reviews cannot be read", async ({ page }) => {
  await page.goto("/apples/sample-reviews-down");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sample Apple Reviews Down");
  await expect(reviews(page)).toContainText("Reviews could not be loaded.");
  await expect(page.getByRole("button", { name: /5 kg box/ })).toBeEnabled();
});

test("long reviews, the form and the admin list fit at 320px", async ({ page, context }) => {
  const order = newOrder();
  const long = `${order.key}${"averylongword".repeat(20)}`;
  await page.setViewportSize({ width: 320, height: 640 });
  await signInAs(context);
  expect((await send(context.request, order, { body: long, title: "T".repeat(80) })).status()).toBe(201);

  await page.goto("/admin/reviews");
  await expect(card(page, order)).toBeVisible();
  expect(await sideways(page), "admin").toBeLessThanOrEqual(0);
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link")).toHaveCount(7);
  for (const link of await nav.getByRole("link").all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
    // The label stays inside its own space.
    expect(await link.evaluate((a) => a.scrollWidth - a.clientWidth)).toBeLessThanOrEqual(0);
  }
  await card(page, order).getByRole("button", { name: "Approve" }).click();
  await expect(card(page, order)).toContainText("On the site");

  await page.goto(order.path);
  await expect(reviews(page).getByRole("listitem")).toContainText(order.key);
  await reviews(page).getByText("Write a review").click();
  await page.getByRole("button", { name: "Send review" }).click();
  expect(await sideways(page), "product").toBeLessThanOrEqual(0);
});

test("admin list: loading, empty, errors, and the last review on a page", async ({ page, context }) => {
  await signInAs(context);
  const review = {
    id: "r1",
    rating: 3,
    title: null,
    body: "Sample stubbed review",
    isVerified: false,
    isFeatured: false,
    createdAt: "2026-12-20T20:00:00.000Z",
    product: { name: "Sample Apple", slug: "sample-in-season" },
  };
  let state: "fail" | "empty" | "two-pages" = "fail";
  let total = 21;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/api\/admin\/reviews(\?.*)?$/, async (route) => {
    await held;
    if (state === "fail") return route.fulfill({ status: 500, json: { error: "Failed to load reviews." } });
    const current = Number(new URL(route.request().url()).searchParams.get("page") ?? 1);
    const items = state === "empty" || (current - 1) * 20 >= total ? [] : [review];
    return route.fulfill({ json: { items, total: state === "empty" ? 0 : total, page: current, pageSize: 20 } });
  });
  let patch = { status: 404, json: { error: "This review no longer exists." } as object };
  await page.route("**/api/admin/reviews/*", (route) => {
    if (route.request().method() === "DELETE") total = 20;
    return route.fulfill(route.request().method() === "DELETE" ? { json: { id: "r1" } } : patch);
  });

  await page.goto("/admin/reviews");
  await expect(page.getByRole("status").filter({ hasText: "Loading reviews…" })).toBeVisible();
  release();
  await expect(page.getByRole("alert").filter({ hasText: "Failed to load reviews." })).toBeVisible();
  state = "empty";
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No reviews yet.")).toBeVisible();
  await page.getByLabel("Show").selectOption("on");
  await expect(page).toHaveURL(/\/admin\/reviews\?show=on$/);
  await expect(page.getByText("No reviews match.")).toBeVisible();

  state = "two-pages";
  await page.goto("/admin/reviews?show=off&page=2");
  const item = page.locator("article");
  // 20 December 20:00 UTC is already the 21st in India.
  await expect(item).toContainText("21 Dec 2026");
  await expect(item).not.toContainText("Verified buyer");
  await item.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "This review no longer exists." })).toBeVisible();

  patch = { status: 200, json: { id: "r1", isFeatured: true } };
  page.once("dialog", (dialog) => dialog.accept());
  await item.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("There is nothing on page 2.")).toBeVisible();
  await page.getByRole("button", { name: "Go to the last page" }).click();
  await expect(page).toHaveURL(/\/admin\/reviews\?show=off$/);
  await expect(item).toContainText("Sample stubbed review");

  // Approving takes it out of "Not on the site".
  total = 1;
  await page.reload();
  await expect(page.getByText("1 review", { exact: true })).toBeVisible();
  state = "empty";
  await item.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("No reviews match.")).toBeVisible();
});
