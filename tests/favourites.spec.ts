import { test, expect, Page } from "@playwright/test";
import { fillDetails, stubPayment } from "./helpers";

// Saved apples, kept in the browser. The apples are the made-up ones in fake-prisma.cjs.

const KEY = "chopal.favourites";
const PRODUCT = "/apples/sample-in-season";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/weather", (route) => route.fulfill({ status: 503, json: {} }));
  await page.route("https://images.example.test/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("https://checkout.razorpay.com/**", (route) => route.abort());
});

const heart = (page: Page, name = "Sample Apple") => page.getByRole("button", { name: `Save ${name}`, exact: true });
const cards = (page: Page) => page.locator("#our-apples article");
const filter = (page: Page) => page.getByRole("group", { name: "Which apples to show" });
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);
const top = async (page: Page, name?: string) => Math.round((await heart(page, name).boundingBox())!.y);

/** Fills storage before the first page only, so later changes stay. */
const startWith = (page: Page, value: string) =>
  page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("started")) return;
      sessionStorage.setItem("started", "1");
      localStorage.setItem(key, value);
    },
    [KEY, value]
  );

/** Page errors and console errors, apart from the photos and weather that are stubbed to fail. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource|_vercel/.test(message.text())) errors.push(message.text());
  });
  return errors;
}

test("an apple saved on its card stays saved after a reload and on its page", async ({ page }) => {
  await page.goto("/");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  await expect(heart(page)).toHaveText("Save");
  await expect(filter(page)).toHaveCount(0);
  expect((await heart(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // A button of its own, not part of a link.
  expect(await heart(page).evaluate((button) => !!button.closest("a"))).toBe(false);

  await heart(page).scrollIntoViewIfNeeded();
  const before = await top(page);
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await expect(heart(page)).toHaveText("Saved");
  await expect(filter(page)).toBeVisible();
  await expect(page.getByText("Saved apples stay in this browser only.")).toHaveCount(1);
  // The filter appears above the cards, but the pressed heart does not jump.
  await expect.poll(async () => Math.abs((await top(page)) - before)).toBeLessThanOrEqual(2);

  await page.reload();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await expect(heart(page, "Sample Apple Low Stock")).toHaveAttribute("aria-pressed", "false");

  await page.goto(PRODUCT);
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  expect(await stored(page)).toBe("[]");
});

test("the filter shows the saved apples and counts only listed ones", async ({ page }) => {
  await startWith(page, '["no-longer-listed","sample-low-stock"]');
  await page.goto("/");
  await expect(cards(page)).toHaveCount(6);
  await expect(filter(page).getByRole("button", { name: "Saved (1)" })).toHaveAttribute("aria-pressed", "false");
  await heart(page).click();
  await heart(page, "Sample Apple Off").click();

  await filter(page).getByRole("button", { name: "Saved (3)" }).click();
  await expect(cards(page)).toHaveCount(3);
  await expect(filter(page).getByRole("button", { name: "All apples" })).toHaveAttribute("aria-pressed", "false");

  // Removing one of several takes its card away: focus moves to the next saved apple.
  await heart(page).click();
  await expect(cards(page)).toHaveCount(2);
  await expect(heart(page, "Sample Apple Low Stock")).toBeFocused();
  // The last card in the list hands focus to the one before.
  await heart(page, "Sample Apple Off").click();
  await expect(heart(page, "Sample Apple Low Stock")).toBeFocused();

  // Removing the last one goes back to every apple, with focus on the same heart.
  await heart(page, "Sample Apple Low Stock").click();
  await expect(cards(page)).toHaveCount(6);
  await expect(filter(page)).toHaveCount(0);
  await expect(heart(page, "Sample Apple Low Stock")).toBeFocused();
  await expect(heart(page, "Sample Apple Low Stock")).toBeInViewport();

  // The filter does not come back on by itself.
  await heart(page).click();
  await expect(cards(page)).toHaveCount(6);
  await expect(filter(page).getByRole("button", { name: "All apples" })).toHaveAttribute("aria-pressed", "true");
});

test("saving works from the keyboard", async ({ page }) => {
  await page.goto("/");
  await heart(page).focus();
  await page.keyboard.press("Space");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await expect(heart(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");

  await page.keyboard.press("Enter");
  await filter(page).getByRole("button", { name: "Saved (1)" }).focus();
  await page.keyboard.press("Enter");
  await expect(cards(page)).toHaveCount(1);
  await page.keyboard.press("Shift+Tab");
  await expect(filter(page).getByRole("button", { name: "All apples" })).toBeFocused();
});

test("two tabs stay in step", async ({ page, context }) => {
  await page.goto("/");
  const other = await context.newPage();
  await other.goto(PRODUCT);
  await expect(heart(other)).toHaveAttribute("aria-pressed", "false");

  await heart(page).click();
  await expect(heart(other)).toHaveAttribute("aria-pressed", "true");
  await filter(page).getByRole("button", { name: "Saved (1)" }).click();
  await heart(other).click();
  await expect(cards(page)).toHaveCount(6);
  await expect(filter(page)).toHaveCount(0);
});

test("blocked storage: saving still works until the page is left", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  const errors = errorsOf(page);
  await page.goto("/");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await filter(page).getByRole("button", { name: "Saved (1)" }).click();
  await expect(cards(page)).toHaveCount(1);
  // Moving to another page inside the site keeps it.
  await cards(page).getByRole("link", { name: "See details of Sample Apple", exact: true }).click();
  await expect(page).toHaveURL(PRODUCT);
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("corrupted storage is ignored and replaced", async ({ page }) => {
  await startWith(page, "{not json");
  const errors = errorsOf(page);
  await page.goto("/");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  await expect(filter(page)).toHaveCount(0);
  await heart(page).click();
  expect(await stored(page)).toBe('["sample-in-season"]');
  expect(errors).toEqual([]);
});

test("a page with saved apples starts without hydration errors", async ({ page }) => {
  await startWith(page, '["sample-in-season"]');
  const errors = errorsOf(page);
  await page.goto(PRODUCT);
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("saved apples are never sent anywhere", async ({ page, context }) => {
  const sent: string[] = [];
  page.on("request", async (request) => {
    sent.push(`${request.url()} ${JSON.stringify(await request.allHeaders().catch(() => ({})))} ${request.postData()}`);
  });
  await page.goto(PRODUCT, { waitUntil: "networkidle" });
  const before = sent.length;
  await heart(page).click();
  await heart(page).click();
  await heart(page).click();
  await page.waitForTimeout(500);
  expect(sent.length, "requests made by saving").toBe(before);

  await page.goto("/", { waitUntil: "networkidle" });
  await filter(page).getByRole("button", { name: "Saved (1)" }).click();
  await page.reload({ waitUntil: "networkidle" });
  expect(sent.join("\n")).not.toMatch(/favourite|\["sample-in-season"\]|%5B%22sample/i);
  expect(await context.cookies()).toEqual([]);
});

test("an open checkout stays open, with what was typed, while filtering", async ({ page }) => {
  await stubPayment(page);
  await page.goto("/");
  await cards(page).filter({ hasText: "Sample Apple Low Stock" }).getByRole("button", { name: /5 kg box/ }).click();
  await fillDetails(page);

  await heart(page).click();
  await filter(page).getByRole("button", { name: "Saved (1)" }).click();
  await expect(cards(page)).toHaveCount(1);
  const checkout = page.locator("#checkout");
  await expect(checkout.getByText("Sample Apple Low Stock", { exact: true })).toBeVisible();
  await expect(checkout.getByLabel("Address")).toHaveValue("1 Test Road");
  await filter(page).getByRole("button", { name: "All apples" }).click();
  await expect(checkout.getByLabel("Address")).toHaveValue("1 Test Road");
});

test("the hearts and filter fit at 320px and leave the photo text clear", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.goto("/");
  await heart(page).click();
  await heart(page, "Sample Apple Sold Out").click();
  await expect(filter(page)).toBeVisible();
  expect(await sideways(), "shop").toBeLessThanOrEqual(0);

  const card = cards(page).first();
  const words = (await card.getByText("Photo not available").boundingBox())!;
  const button = (await heart(page).boundingBox())!;
  expect(button.y).toBeGreaterThanOrEqual(words.y + words.height);

  await page.goto(PRODUCT);
  await expect(heart(page)).toBeVisible();
  expect(await sideways(), "product").toBeLessThanOrEqual(0);
});
