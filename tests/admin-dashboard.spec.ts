import { test, expect } from "@playwright/test";
import { signInAs } from "./helpers";

const order = {
  id: "o1",
  orderNumber: "CHP-ORD-1700000000000-TESTORDER",
  name: "Test Buyer",
  total: 1250.5,
  status: "PROCESSING",
  createdAt: "2026-01-30T10:00:00.000Z",
};

const days = Array.from({ length: 30 }, (_, i) => ({
  date: `2026-01-${String(i + 1).padStart(2, "0")}`,
  revenue: i === 29 ? 1250.5 : 0,
  orders: i === 29 ? 1 : 0,
}));

const period = { revenue: 1250.5, orders: 1 };

const data = {
  revenue: { today: period, week: period, month: period },
  days,
  statuses: [{ status: "PROCESSING", count: 1 }],
  toShip: { count: 1, orders: [order] },
  refunds: { count: 0, orders: [] },
  newEnquiries: 2,
  upcomingTours: 1,
  lowStockKg: 50,
  lowStock: [{ id: "p1", name: "Test Apple", stockKg: 12 }],
  recent: [{ ...order, paymentStatus: "COMPLETED" }],
};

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

test("upcoming tours alone are not a problem, new enquiries are", async ({ page, context }) => {
  await signInAs(context);
  let newEnquiries = 0;
  await page.route("**/api/admin/dashboard", (route) =>
    route.fulfill({ json: { ...data, toShip: { count: 0, orders: [] }, newEnquiries } })
  );
  await page.goto("/admin/dashboard");
  await expect(page.getByText("Nothing needs attention.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Upcoming booked tours 1" })).toBeVisible();

  newEnquiries = 1;
  await page.reload();
  await expect(page.getByRole("link", { name: "New wholesale enquiries 1" })).toBeVisible();
  await expect(page.getByText("Nothing needs attention.")).toBeHidden();
});
