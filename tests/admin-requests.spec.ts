import { test, expect, Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Tour bookings, wholesale enquiries and stay requests. The APIs are stubbed, so no database is needed.

const booking = {
  id: "b1",
  bookingNumber: "CHP-TOUR-000001",
  guestName: "Test Guest",
  guestEmail: "guest+a&b@example.com",
  guestPhone: "098765 43210",
  guestCount: 3,
  tourDate: "2026-12-27T00:00:00.000Z",
  tourSlot: "MORNING_9AM",
  tourType: "HARVEST_WALK",
  dietaryRestrictions: null,
  specialRequests: "AVeryLongRequestWithoutAnySpacesToCheckThatItStillWrapsOnAPhone",
  amount: "1500",
  paymentStatus: "PENDING",
  status: "CONFIRMED",
  createdAt: "2026-12-20T10:00:00.000Z",
};

const enquiry = {
  id: "e1",
  inquiryNumber: "CHP-B2B-000001",
  companyName: "Sample Traders",
  contactName: "Test Contact",
  email: "buyer@example.com",
  phone: "12345 67890",
  designation: "Buyer",
  businessType: "HOTEL_RESTAURANT",
  annualVolumeKg: "12000",
  targetPrice: null,
  varieties: ["ROYAL_DELICIOUS", "DARK_BARON"],
  deliveryCity: "Testville",
  deliveryState: "Sample State",
  deliveryPincode: "110001",
  packagingType: "WOODEN_CRATE_20KG",
  deliveryFrequency: "BIWEEKLY",
  startDate: "2026-12-20T10:00:00.000Z",
  contractMonths: 6,
  specialRequirements: null,
  status: "NEW",
  createdAt: "2026-12-20T10:00:00.000Z",
};

const stay = {
  id: "s1",
  requestNumber: "CHP-STAY-000001",
  guestName: "Test Guest",
  guestEmail: "guest@example.com",
  guestPhone: "098765 43210",
  stayType: "HALL",
  guestCount: 4,
  checkIn: "2027-09-11T00:00:00.000Z",
  checkOut: "2027-09-13T00:00:00.000Z",
  mealsWanted: true,
  specialRequests: "AVeryLongRequestWithoutAnySpacesToCheckThatItStillWrapsOnAPhone",
  status: "REQUESTED",
  createdAt: "2026-12-20T10:00:00.000Z",
};

/** Answers the list API and records what was asked and sent. */
async function stub(page: Page, name: "bookings" | "enquiries" | "stays", item: object, total = 45) {
  const asked: Record<string, string>[] = [];
  const sent: unknown[] = [];
  const reply = { fail: "" };
  await page.route(new RegExp(`/api/admin/${name}(\\?.*)?$`), (route) => {
    const params = new URL(route.request().url()).searchParams;
    asked.push(Object.fromEntries(params));
    const current = Number(params.get("page") ?? 1);
    return route.fulfill({ json: { items: total ? [item] : [], total, page: current, pageSize: 20 } });
  });
  await page.route(`**/api/admin/${name}/*`, (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    return reply.fail
      ? route.fulfill({ status: 409, json: { error: reply.fail } })
      : route.fulfill({ json: { id: "x", status: body.status } });
  });
  return { asked, sent, reply };
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("tour bookings: list, filters, pages and contact links", async ({ page }) => {
  const { asked } = await stub(page, "bookings", booking);
  await page.goto("/admin/bookings");

  await expect(page.getByText("45 bookings")).toBeVisible();
  await expect(page.getByText("New requests start as Booked. Call the guest to confirm the visit.")).toBeVisible();
  const card = page.locator("article");
  for (const text of ["CHP-TOUR-000001", "Test Guest", "27 Dec", "10:00 AM to 3:00 PM", "Harvest walk", "₹1,500, not paid"]) {
    await expect(card).toContainText(text);
  }
  await expect(card.locator(".badge")).toHaveText("Booked");

  await expect(page.getByRole("link", { name: "Call Test Guest" })).toHaveAttribute("href", "tel:09876543210");
  await expect(page.getByRole("link", { name: "WhatsApp Test Guest" })).toHaveAttribute(
    "href",
    `https://wa.me/919876543210?text=${encodeURIComponent("Hello, this is Chopal Apple Orchard about your tour booking CHP-TOUR-000001.")}`
  );
  await expect(page.getByRole("link", { name: "Email Test Guest" })).toHaveAttribute(
    "href",
    "mailto:guest%2Ba%26b@example.com?subject=Your%20tour%20booking%20CHP-TOUR-000001"
  );
  expect(await sideways(page)).toBeLessThanOrEqual(0);

  // The sections fit, and the current one is marked.
  const nav = page.getByRole("navigation", { name: "Admin" });
  for (const name of ["Dashboard", "Orders", "Products", "Tours", "Wholesale"]) {
    await expect(nav.getByRole("link", { name })).toBeInViewport({ ratio: 1 });
  }
  await expect(nav.getByRole("link", { name: "Tours" })).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 3")).toBeVisible();

  await page.getByLabel("Status", { exact: true }).selectOption("COMPLETED");
  await page.getByLabel("Visit date").selectOption("past");
  await expect(page).toHaveURL(/\/admin\/bookings\?status=COMPLETED&when=past$/);
  await expect.poll(() => asked.at(-1)).toEqual({ status: "COMPLETED", when: "past" });

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/admin\/bookings$/);
});

test("a status change sends the old and new status, or says why not", async ({ page }) => {
  const { sent, reply } = await stub(page, "bookings", booking);
  await page.goto("/admin/bookings");
  const select = page.getByLabel("Update status");
  await expect(select.locator("option")).toHaveText(["Select next status…", "Completed", "Cancelled", "Did not come"]);

  reply.fail = "This just changed. Refresh and try again.";
  await select.selectOption("CANCELLED");
  await expect(page.getByText("This just changed. Refresh and try again.")).toBeVisible();
  await expect(page.locator("article .badge")).toHaveText("Booked");

  reply.fail = "";
  await select.selectOption("COMPLETED");
  await expect(page.locator("article .badge")).toHaveText("Completed");
  await expect(select.locator("option")).toHaveText(["Select next status…", "Booked"]);
  expect(sent).toEqual([
    { status: "CANCELLED", from: "CONFIRMED" },
    { status: "COMPLETED", from: "CONFIRMED" },
  ]);
});

test("wholesale enquiries: list, filter and status change", async ({ page }) => {
  const { asked, sent } = await stub(page, "enquiries", enquiry, 1);
  await page.goto("/admin/enquiries");

  await expect(page.getByText("1 enquiry", { exact: true })).toBeVisible();
  const card = page.locator("article");
  for (const text of [
    "Sample Traders",
    "Test Contact, Buyer",
    "Hotel, restaurant or café",
    "12,000 kg",
    "Royal Delicious, Dark Baron",
    "Wooden crate, 20 kg",
    "Every two weeks",
    "Not given",
    "6 months",
  ]) {
    await expect(card).toContainText(text);
  }
  await expect(card).not.toContainText("Target price");
  // Not an Indian mobile number, so no WhatsApp link.
  await expect(page.getByRole("link", { name: "Call Test Contact" })).toHaveAttribute("href", "tel:1234567890");
  await expect(page.getByRole("link", { name: "WhatsApp Test Contact" })).toHaveCount(0);
  expect(await sideways(page)).toBeLessThanOrEqual(0);

  await page.getByLabel("Status", { exact: true }).selectOption("NEW");
  await expect(page).toHaveURL(/status=NEW$/);
  await expect.poll(() => asked.at(-1)).toEqual({ status: "NEW" });

  await page.getByLabel("Update status").selectOption("QUOTE_SENT");
  await expect(card.locator(".badge")).toHaveText("Quote sent");
  expect(sent).toEqual([{ status: "QUOTE_SENT", from: "NEW" }]);
});

test("stay requests: list, filters, contact links and status changes", async ({ page }) => {
  const { asked, sent, reply } = await stub(page, "stays", stay, 1);
  await page.goto("/admin/stays");

  await expect(page.getByText("1 stay request", { exact: true })).toBeVisible();
  const card = page.locator("article");
  for (const text of ["CHP-STAY-000001", "Test Guest", "11 Sep", "13 Sep", "Bed in the hall", "4", "Wanted"]) {
    await expect(card).toContainText(text);
  }
  await expect(card.locator(".badge")).toHaveText("Requested");
  await expect(page.getByRole("link", { name: "WhatsApp Test Guest" })).toHaveAttribute(
    "href",
    `https://wa.me/919876543210?text=${encodeURIComponent("Hello, this is Chopal Apple Orchard about your stay request CHP-STAY-000001.")}`
  );
  expect(await sideways(page)).toBeLessThanOrEqual(0);

  // All nine sections fit, each label inside its own space.
  const links = page.getByRole("navigation", { name: "Admin" }).getByRole("link");
  await expect(links).toHaveCount(9);
  for (const link of await links.all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
    expect(await link.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
  }
  await expect(links.filter({ hasText: "Stays" })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Stay dates").selectOption("upcoming");
  await expect.poll(() => asked.at(-1)).toEqual({ when: "upcoming" });

  const select = page.getByLabel("Update status");
  await expect(select.locator("option")).toHaveText(["Select next status…", "Confirmed", "Declined"]);
  reply.fail = "This just changed. Refresh and try again.";
  await select.selectOption("DECLINED");
  await expect(page.getByText("This just changed. Refresh and try again.")).toBeVisible();
  reply.fail = "";
  await select.selectOption("CONFIRMED");
  await expect(card.locator(".badge")).toHaveText("Confirmed");
  await expect(select.locator("option")).toHaveText(["Select next status…", "Cancelled"]);
  expect(sent).toEqual([
    { status: "DECLINED", from: "REQUESTED" },
    { status: "CONFIRMED", from: "REQUESTED" },
  ]);
});

test("before the stays table exists, the page says which file to apply", async ({ page }) => {
  const notice = "Stay requests are not set up in the database yet. Apply prisma/sql/004_farm_stay_requests.sql.";
  await page.route("**/api/admin/stays", (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20, notice } })
  );
  await page.goto("/admin/stays");
  await expect(page.getByRole("status").filter({ hasText: "004_farm_stay_requests.sql" })).toHaveText(notice);
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(page.getByText("No stay requests yet.")).toHaveCount(0);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("empty lists and load errors read differently", async ({ page }) => {
  await stub(page, "bookings", booking, 0);
  await page.goto("/admin/bookings");
  await expect(page.getByText("No tour bookings yet.")).toBeVisible();
  await page.goto("/admin/bookings?when=upcoming");
  await expect(page.getByText("No bookings match.")).toBeVisible();

  let fail = true;
  await page.route("**/api/admin/enquiries", (route) =>
    fail
      ? route.fulfill({ status: 500, json: { error: "Failed to load enquiries." } })
      : route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } })
  );
  await page.goto("/admin/enquiries");
  await expect(page.getByText("Failed to load enquiries.")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No wholesale enquiries yet.")).toBeVisible();
});

test("order details offer WhatsApp, and the slip keeps Orders marked", async ({ page }) => {
  const order = {
    id: "o1",
    orderNumber: "CHP-ORD-1-TEST",
    status: "PROCESSING",
    paymentStatus: "COMPLETED",
    shippingName: "Test Receiver",
    shippingPhone: "+91 98765-43210",
    createdAt: "2026-01-01T10:00:00.000Z",
    items: [],
  };
  await page.route(/\/api\/orders(\?.*)?$/, (route) =>
    route.fulfill({ json: { orders: [order], total: 1, page: 1, pageSize: 20 } })
  );
  await page.route("**/api/admin/orders/o1", (route) => route.fulfill({ json: order }));
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "View details" }).click();
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute(
    "href",
    `https://wa.me/919876543210?text=${encodeURIComponent("Hello, this is Chopal Apple Orchard about your order CHP-ORD-1-TEST.")}`
  );

  await page.goto("/admin/orders/o1/slip");
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Orders" })).toHaveAttribute("aria-current", "true");
});
