import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

const order = {
  id: "o1",
  orderNumber: "CHP-ORD-1700000000000-TESTORDER",
  name: "Test Buyer",
  total: 1250.5,
  status: "PROCESSING",
  createdAt: "2026-01-30T10:00:00.000Z",
};

// 90 days ending 30 January, with one sale today, one 20 days back and one 60 days back.
const SALES: Record<number, number> = { 89: 1250.5, 69: 500, 29: 2000 };
const days = Array.from({ length: 90 }, (_, i) => ({
  date: new Date(Date.UTC(2025, 10, 2 + i)).toISOString().slice(0, 10),
  revenue: SALES[i] ?? 0,
  orders: SALES[i] ? 1 : 0,
}));

const top = (...names: string[]) => ({
  products: names.map((name, i) => ({ id: name, name, kg: 12.5 - i, revenue: 900 - i * 100 })),
  otherProducts: 0,
});

const data = {
  updatedAt: "2026-01-30T10:00:00.000Z",
  revenue: {
    today: { revenue: 1250.5, orders: 1 },
    7: { revenue: 1250.5, orders: 1 },
    30: { revenue: 1750.5, orders: 2 },
    90: { revenue: 3750.5, orders: 3 },
  },
  topProducts: {
    7: top("Week Apple"),
    30: top("Month Apple", "Week Apple"),
    90: { ...top("Season Apple", "Month Apple", "Week Apple"), otherProducts: 2 },
  },
  days,
  statuses: [{ status: "PROCESSING", count: 1 }],
  toShip: { count: 1, orders: [order] },
  refunds: { count: 0, orders: [] as object[] },
  newEnquiries: 2,
  upcomingTours: 1,
  newStays: 0,
  failedEmails: 3,
  lowStockKg: 50,
  lowStock: [
    { id: "p0", name: "Empty Apple", stockKg: 2, soldOut: true },
    { id: "p1", name: "Test Apple", stockKg: 12, soldOut: false },
  ],
  recent: [{ ...order, paymentStatus: "COMPLETED" }],
};

const none = { revenue: 0, orders: 0 };
const noProducts = { products: [], otherProducts: 0 };

/** Signs in, answers the dashboard with what `reply` returns, and opens it. */
async function open(page: Page, context: BrowserContext, reply: () => object = () => data) {
  await signInAs(context);
  await page.route("**/api/admin/dashboard", (route) => route.fulfill({ json: reply() }));
  await page.goto("/admin/dashboard");
}

const periodButton = (page: Page, days: number) => page.getByRole("button", { name: `${days} days`, exact: true });

const pageWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test("the dashboard recovers from an error and fits the screen", async ({ page, context }) => {
  await signInAs(context);
  let fail = true;
  await page.route("**/api/admin/dashboard", (route) =>
    fail ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: data })
  );
  await page.goto("/admin/dashboard");

  await expect(page.getByText("Failed to load the dashboard.")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Paid, not shipped/ })).toBeVisible();

  await expect(page.getByRole("link", { name: "Emails that failed or need checking 3" })).toHaveAttribute(
    "href",
    "/admin/emails"
  );
  await expect(page.getByRole("link", { name: "New wholesale enquiries 2" })).toHaveAttribute(
    "href",
    "/admin/enquiries?status=NEW"
  );
  await expect(page.getByRole("link", { name: "Upcoming booked tours 1" })).toHaveAttribute(
    "href",
    "/admin/bookings?status=CONFIRMED&when=upcoming"
  );

  const chart = page.getByRole("slider", { name: "Paid revenue by day" });
  await expect(chart).toHaveAttribute("aria-valuetext", "30 Jan: ₹1,250.50, 1 order");
  await chart.press("ArrowLeft");
  await expect(chart).toHaveAttribute("aria-valuetext", "29 Jan: ₹0, 0 orders");

  await page.getByText("Show as a table").click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("upcoming tours alone are not a problem, new enquiries and failed emails are", async ({ page, context }) => {
  await signInAs(context);
  let newEnquiries = 0;
  let failedEmails = 0;
  await page.route("**/api/admin/dashboard", (route) =>
    route.fulfill({ json: { ...data, toShip: { count: 0, orders: [] }, newEnquiries, failedEmails } })
  );
  await page.goto("/admin/dashboard");
  await expect(page.getByText("Nothing needs attention.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Upcoming booked tours 1" })).toBeVisible();

  newEnquiries = 1;
  await page.reload();
  await expect(page.getByRole("link", { name: "New wholesale enquiries 1" })).toBeVisible();
  await expect(page.getByText("Nothing needs attention.")).toBeHidden();

  newEnquiries = 0;
  failedEmails = 1;
  await page.reload();
  await expect(page.getByRole("link", { name: "Emails that failed or need checking 1" })).toBeVisible();
  await expect(page.getByText("Nothing needs attention.")).toBeHidden();
});

test("switching the period changes the chart, table and top products without a new request", async ({ page, context }) => {
  let requests = 0;
  await open(page, context, () => (requests++, data));
  const products = page.getByRole("region", { name: "Top products" });
  const rows = page.getByRole("table").getByRole("row");
  await expect(periodButton(page, 30)).toHaveAttribute("aria-pressed", "true");
  await expect(products.getByRole("listitem")).toHaveText([/Month Apple.*₹900.*12.5 kg sold/, /Week Apple/]);
  await page.getByText("Show as a table").click();
  await expect(rows).toHaveCount(31);
  const loaded = requests;

  await periodButton(page, 7).click();
  await expect(page.getByRole("heading", { name: "Last 7 days" })).toBeVisible();
  await expect(periodButton(page, 30)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuemax", "7");
  await expect(rows).toHaveCount(8);
  await expect(products.getByRole("listitem")).toHaveText([/Week Apple/]);

  await periodButton(page, 90).click();
  await expect(page.getByRole("slider", { name: "Paid revenue by week" })).toHaveAttribute("aria-valuemax", "13");
  await expect(rows).toHaveCount(14);
  await expect(page.getByRole("rowheader", { name: "24–30 Jan" })).toBeVisible();
  await expect(products.getByRole("listitem")).toHaveText([/Season Apple/, /Month Apple/, /Week Apple/]);
  await expect(products.getByText("2 other products also sold.")).toBeVisible();
  expect(requests).toBe(loaded);
});

test("the keyboard reads the daily and weekly bars, from the latest each time", async ({ page, context }) => {
  await open(page, context);
  const chart = page.getByRole("slider");

  await periodButton(page, 7).click();
  await expect(chart).toHaveAttribute("aria-valuetext", "30 Jan: ₹1,250.50, 1 order");
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuetext", "24 Jan: ₹0, 0 orders");
  await chart.press("ArrowRight");
  await expect(chart).toHaveAttribute("aria-valuetext", "25 Jan: ₹0, 0 orders");

  await periodButton(page, 90).click();
  await expect(chart).toHaveAttribute("aria-valuetext", "24–30 Jan: ₹1,250.50, 1 order");
  await chart.press("ArrowLeft");
  await expect(chart).toHaveAttribute("aria-valuetext", "17–23 Jan: ₹0, 0 orders");
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuetext", "2–7 Nov: ₹0, 0 orders");
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-valuenow", "13");
});

test("low stock says which products are sold out", async ({ page, context }) => {
  await open(page, context);
  const stock = page.getByRole("region", { name: "Low stock" });
  await expect(stock.getByRole("listitem")).toHaveText([/Empty Apple.*Sold out.*2 kg left/, /Test Apple.*Low.*12 kg left/]);
  await expect(stock.getByRole("link", { name: "Manage products" })).toHaveAttribute("href", "/admin/products");
});

test("placeholders show while the first load runs", async ({ page, context }) => {
  await signInAs(context);
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/admin/dashboard", async (route) => {
    await held;
    await route.fulfill({ json: data });
  });
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("status").filter({ hasText: "Loading dashboard…" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh" })).toBeHidden();
  answer();
  await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
  await expect(page.getByText("Loading dashboard…")).toBeHidden();
});

test("a failed refresh keeps the numbers on screen", async ({ page, context }) => {
  await signInAs(context);
  let status = 200;
  let answer = () => {};
  let held = Promise.resolve();
  let current = data;
  await page.route("**/api/admin/dashboard", async (route) => {
    await held;
    await route.fulfill({ status, json: current });
  });
  await page.goto("/admin/dashboard");
  await expect(page.getByText("Updated 3:30 pm")).toBeVisible();

  status = 500;
  held = new Promise<void>((resolve) => (answer = resolve));
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("button", { name: "Refreshing…" })).toBeDisabled();
  await expect(page.getByText("₹3,750.50")).toBeVisible();
  answer();
  await expect(page.getByText("Could not refresh. These are still the numbers from 3:30 pm.")).toBeVisible();
  await expect(page.getByText("₹3,750.50")).toBeVisible();

  status = 200;
  current = { ...data, updatedAt: "2026-01-30T10:05:00.000Z" };
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Updated 3:35 pm")).toBeVisible();
  await expect(page.getByText("Could not refresh.")).toBeHidden();
});

test("an empty period points to a longer one that has sales", async ({ page, context }) => {
  const quiet = {
    ...data,
    revenue: { ...data.revenue, today: none, 7: none, 30: none },
    topProducts: { ...data.topProducts, 7: noProducts, 30: noProducts },
  };
  await open(page, context, () => quiet);
  await expect(page.getByText("No paid orders in the last 30 days.")).toBeVisible();
  await expect(page.getByText("No products sold in the last 30 days.")).toBeVisible();
  await expect(page.getByRole("slider")).toBeHidden();

  await page.getByRole("button", { name: "Show last 90 days" }).click();
  await expect(periodButton(page, 90)).toHaveAttribute("aria-pressed", "true");
  await expect(periodButton(page, 90)).toBeFocused();
  await expect(page.getByRole("slider", { name: "Paid revenue by week" })).toBeVisible();
});

test("nothing sold, nothing low and nothing to do each say so", async ({ page, context }) => {
  await open(page, context, () => ({
    ...data,
    revenue: { today: none, 7: none, 30: none, 90: none },
    topProducts: { 7: noProducts, 30: noProducts, 90: noProducts },
    toShip: { count: 0, orders: [] },
    newEnquiries: 0,
    failedEmails: 0,
    lowStock: [],
  }));
  await expect(page.getByText("Nothing needs attention.")).toBeVisible();
  await expect(page.getByText("No paid orders in the last 30 days.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Show last/ })).toBeHidden();
  await expect(page.getByText("No products sold in the last 30 days.")).toBeVisible();
  await expect(page.getByText("Nothing is running low.")).toBeVisible();
});

test("a shop without orders gets one message", async ({ page, context }) => {
  await open(page, context, () => ({
    ...data,
    statuses: [{ status: "PENDING", count: 0 }],
    toShip: { count: 0, orders: [] },
    newEnquiries: 0,
    upcomingTours: 0,
    failedEmails: 0,
    lowStock: [],
    recent: [],
  }));
  await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Manage products" })).toHaveAttribute("href", "/admin/products");
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveCount(1);
});

test("long names and large amounts fit a 320px screen", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const name = `Royal${"Delicious".repeat(9)} from a very long orchard block name`;
  const amount = 1234567.5;
  const big = { revenue: amount, orders: 12345 };
  const long = { products: [{ id: "p1", name, kg: 123456.75, revenue: amount }], otherProducts: 12 };
  await open(page, context, () => ({
    ...data,
    revenue: { today: big, 7: big, 30: big, 90: big },
    topProducts: { 7: long, 30: long, 90: long },
    days: days.map((day) => ({ ...day, revenue: amount, orders: 100 })),
    toShip: { count: 1, orders: [{ ...order, name, total: amount }] },
    lowStock: [{ id: "p1", name, stockKg: 49.75, soldOut: false }],
    recent: [{ ...order, name, total: amount, paymentStatus: "COMPLETED" }],
  }));
  await page.getByText("Show as a table").click();
  for (const period of [7, 30, 90]) {
    await periodButton(page, period).click();
    expect(await pageWidth(page)).toBeLessThanOrEqual(320);
  }
  // Each tile holds its amount.
  const spills = await page
    .locator("dd > span:first-child")
    .evaluateAll((spans) => spans.filter((span) => span.scrollWidth > span.clientWidth).length);
  expect(spills).toBe(0);
});
