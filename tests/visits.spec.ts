import { test, expect, type APIRequestContext, type TestInfo } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { indiaDate } from "../lib/dashboard";

// Orchard visit requests against the real route, with the fake database.

/** A future date of its own for each project, retry and test: they all share one server. */
function visitDate(info: TestInfo, test: number) {
  const days = 30 + test + 10 * info.retry + (info.project.name === "desktop" ? 0 : 100);
  return indiaDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

const visit = (visitDate: string, guestsCount: number) => ({
  guestName: "Test Guest",
  guestEmail: "guest@example.com",
  guestPhone: "9000000000",
  visitDate,
  guestsCount,
});

/** Each request comes from its own address, so the rate limit stays out of the way. */
const send = (request: APIRequestContext, data: object) =>
  request.post("/api/bookings", { headers: { "x-real-ip": randomUUID() }, data });

test("a past date or a time that is not offered is refused", async ({ request }, info) => {
  const past = await send(request, visit(indiaDate(new Date(Date.now() - 24 * 60 * 60 * 1000)), 2));
  expect(past.status()).toBe(400);
  expect(await past.json()).toEqual({ error: "That date has passed. Please choose today or a later date." });

  const slot = await send(request, { ...visit(visitDate(info, 0), 2), tourSlot: "SUNSET_5PM" });
  expect(slot.status()).toBe(400);
  expect(await slot.json()).toEqual({ error: "That visit time is not offered." });
});

test("of two requests for 6 guests at once, exactly one is booked", async ({ request }, info) => {
  const date = visitDate(info, 1);
  const results = await Promise.all([send(request, visit(date, 6)), send(request, visit(date, 6))]);
  expect(results.map((result) => result.status()).sort()).toEqual([201, 409]);

  const booked = results.find((result) => result.status() === 201)!;
  expect(await booked.json()).toEqual({ bookingNumber: expect.stringMatching(/^CHP-TOUR-\d{6}$/) });
  const refused = results.find((result) => result.status() === 409)!;
  expect(await refused.json()).toEqual({
    error: "Only 4 places are left on that day. Choose fewer guests or another date.",
  });
});

test("the form says a day is full and keeps what was typed for another date", async ({ page, request }, info) => {
  const full = visitDate(info, 2);
  expect((await send(request, visit(full, 10))).status()).toBe(201);

  await page.setExtraHTTPHeaders({ "x-real-ip": randomUUID() });
  await page.goto("/");
  const tour = page.locator("#visit-us");
  await tour.getByLabel("Full name").fill("Test Buyer");
  await tour.getByLabel("Phone number").fill("9000000000");
  await tour.getByLabel("Email address").fill("buyer@example.com");
  await tour.getByLabel("Visit date").fill(full);
  await tour.getByRole("button", { name: "Request visit" }).click();
  await expect(tour.getByRole("alert")).toHaveText("That day is full. Please choose another date.");
  await expect(tour.getByLabel("Full name")).toHaveValue("Test Buyer");
  await expect(tour.getByLabel("Visit date")).toHaveValue(full);

  await tour.getByLabel("Visit date").fill(visitDate(info, 3));
  await tour.getByRole("button", { name: "Request visit" }).click();
  await expect(tour.getByRole("group", { name: "Request received" })).toContainText(/Reference: CHP-TOUR-\d{6}/);
});

test.describe("from a time zone behind India", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("the earliest date in the form is today in India", async ({ page }) => {
    // Noon on 1 January where the visitor is, already 2 January in India.
    await page.clock.setFixedTime(new Date("2030-01-01T20:00:00Z"));
    await page.goto("/");
    await expect(page.locator("#visit-us").getByLabel("Visit date")).toHaveAttribute("min", "2030-01-02");
  });
});
