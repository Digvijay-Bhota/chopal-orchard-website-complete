import { test, expect } from "@playwright/test";

test("track an order by number and phone", async ({ page }) => {
  await page.route("**/api/track", (route) =>
    route.fulfill({ json: { status: "SHIPPED", trackingUrl: "https://courier.example/1" } })
  );
  await page.goto("/track");

  await page.getByRole("button", { name: "Check order" }).click();
  await expect(page.getByText("Enter your order number.")).toBeVisible();
  await expect(page.getByText("Enter the 10 digit phone number.")).toBeVisible();

  await page.getByLabel("Order number").fill("CHP-ORD-1");
  await page.getByLabel("Phone number").fill("9000000000");
  await page.getByRole("button", { name: "Check order" }).click();
  await expect(page.getByText("Shipped")).toBeVisible();
  await expect(page.getByRole("link", { name: "Track shipment" })).toHaveAttribute(
    "href",
    "https://courier.example/1"
  );
});

test("an unknown order shows one plain message", async ({ page }) => {
  await page.route("**/api/track", (route) =>
    route.fulfill({ status: 404, json: { error: "No order matches that order number and phone." } })
  );
  await page.goto("/track");
  await page.getByLabel("Order number").fill("CHP-ORD-2");
  await page.getByLabel("Phone number").fill("9000000000");
  await page.getByRole("button", { name: "Check order" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No order matches" })).toBeVisible();
});

// The real route: bad input is refused and then limited, before any database use.
test("the tracking API is rate limited", async ({ request }, info) => {
  const headers = { "x-real-ip": `e2e-${info.project.name}` };
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    statuses.push((await request.post("/api/track", { headers, data: {} })).status());
  }
  expect(statuses.slice(0, 10)).toEqual(Array(10).fill(400));
  expect(statuses[10]).toBe(429);
});
