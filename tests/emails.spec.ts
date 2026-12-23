import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test, expect, type APIRequestContext, type BrowserContext } from "@playwright/test";
import { indiaDate } from "../lib/dashboard";
import { E2E_CRON_SECRET, E2E_OUTBOX } from "../playwright.config";
import { captured, signInAs, verify, webhook } from "./helpers";

// Emails from the real routes, with the fake database and a fake Resend (see the fake-*.cjs files).
// An email holding "fail-once-" is refused the first time.

type Posted = { key: string; to: string[]; subject: string; html: string; delivered: boolean };

/** What the fake Resend was given that matches. */
const outbox = (matches: (email: Posted) => boolean): Posted[] =>
  existsSync(E2E_OUTBOX)
    ? readFileSync(E2E_OUTBOX, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .filter(matches)
    : [];

/** The emails about one made-up order. */
const forOrder = (key: string) => outbox((email) => email.key.split("/")[0].endsWith(`:pay-${key}`));
const kinds = (emails: Posted[]) => emails.map((email) => email.key.split(":")[0]).sort();

/** Emails are sent after the response, so they have to be waited for. */
const expectKinds = (key: string, expected: string[]) => expect.poll(() => kinds(forOrder(key))).toEqual(expected);

const newKey = () => randomUUID().slice(0, 13);

async function problems(context: BrowserContext): Promise<{ id: string; subject: string }[]> {
  await signInAs(context);
  const items = [];
  for (let page = 1; ; page++) {
    const data = await (await context.request.get(`/api/admin/emails?page=${page}`)).json();
    items.push(...data.items);
    if (page * data.pageSize >= data.total) return items;
  }
}

const post = (request: APIRequestContext, path: string, data: object) =>
  request.post(path, { headers: { "x-real-ip": randomUUID() }, data });

test("verify and the webhook at once send one email to the buyer and one to the owner", async ({ request }) => {
  const key = newKey();
  const [first, second] = await Promise.all([
    webhook(request, captured(key)),
    verify(request, key, `pay_captured_${key}`),
  ]);
  expect([first.status(), second.status()]).toEqual([200, 200]);

  await expectKinds(key, ["order-confirmation", "owner-order"]);
  await webhook(request, captured(key));
  // Nothing shows that an email was not sent, so give the late one time to appear.
  await new Promise((done) => setTimeout(done, 500));
  const emails = forOrder(key);
  expect(kinds(emails)).toEqual(["order-confirmation", "owner-order"]);
  const [buyer, owner] = emails.sort((a, b) => a.key.localeCompare(b.key));
  expect([buyer.to, owner.to]).toEqual([["buyer@example.test"], ["owner@example.test"]]);
  expect(owner.html).toContain("Sample Apple Ordered: 5 kg");
  expect(owner.html).toContain("1 Test Road, Testville, Test State 110001");
});

test("shipping an order emails the buyer", async ({ context, request }) => {
  const key = newKey();
  await webhook(request, captured(key));
  await signInAs(context);
  for (const status of ["PACKED", "SHIPPED"]) {
    const response = await context.request.patch(`/api/orders/pay-${key}`, { data: { status } });
    expect(response.status(), status).toBe(200);
  }
  await expectKinds(key, ["order-confirmation", "order-shipped", "owner-order"]);
});

test("a failed email leaves the order paid, shows in admin and is sent again once", async ({ page, context, request }) => {
  const key = `fail-once-${newKey()}`;
  const paid = await webhook(request, captured(key));
  expect(paid.status()).toBe(200);
  expect((await (await request.get(`/api/orders/pay-${key}`)).json()).order).toMatchObject({ paymentStatus: "COMPLETED" });
  await expectKinds(key, ["order-confirmation", "owner-order"]);

  const mine = async () => (await problems(context)).filter((item) => item.id.endsWith(`:pay-${key}`));
  await expect.poll(async () => (await mine()).map((item) => item.id).sort()).toEqual([
    `order-confirmation:pay-${key}`,
    `owner-order:pay-${key}`,
  ]);

  await page.goto("/admin/emails");
  const card = page.getByRole("article").filter({ hasText: `New paid order SAMPLE-${key}` });
  await expect(card).toContainText("Failed");
  await expect(card).toContainText("Resend refused it (validation_error, 422)");
  await expect(card).toContainText("owner@example.test");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Emails" })).toBeInViewport();

  await card.getByRole("button", { name: "Send again" }).click();
  await expect(page.getByText("Email sent.")).toBeVisible();
  await expect(card).toHaveCount(0);

  const again = await context.request.post("/api/admin/emails", { data: { id: `owner-order:pay-${key}` } });
  expect(again.status()).toBe(409);
  const owner = forOrder(key).filter((email) => email.key.startsWith("owner-order:"));
  expect(owner.map((email) => email.delivered)).toEqual([false, true]);

  // Two requests at once for the other one.
  const both = await Promise.all(
    [1, 2].map(() => context.request.post("/api/admin/emails", { data: { id: `order-confirmation:pay-${key}` } }))
  );
  expect(both.map((response) => response.status()).sort()).toEqual([200, 409]);
  expect(forOrder(key).filter((email) => email.key.startsWith("order-confirmation:"))).toHaveLength(2);
  expect(await mine()).toEqual([]);
});

/** Waits for the refused owner alert holding `text`, then for it to be listed in admin under `number`. */
async function expectFailedAlert(context: BrowserContext, text: string, number: string) {
  await expect.poll(() => outbox((email) => email.html.includes(text)).map((email) => email.delivered)).toEqual([false]);
  await expect
    .poll(async () => (await problems(context)).filter((item) => item.subject.includes(number)))
    .toHaveLength(1);
}

test("a failed visit alert does not fail the request", async ({ context, request }) => {
  const guestName = `Test Guest fail-once-${newKey()}`;
  // Far ahead and spread out, so it never fills a day the other tests use.
  const days = 500 + Math.floor(Math.random() * 1000);
  const response = await post(request, "/api/bookings", {
    guestName,
    guestEmail: "guest@example.test",
    guestPhone: "9000000000",
    visitDate: indiaDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000)),
    guestsCount: 1,
  });
  expect(response.status()).toBe(201);
  const { bookingNumber } = await response.json();
  await expectFailedAlert(context, guestName, bookingNumber);
});

test("a failed enquiry alert does not fail the enquiry", async ({ context, request }) => {
  const companyName = `Sample Company fail-once-${newKey()}`;
  const response = await post(request, "/api/b2b", {
    companyName,
    contactName: "Test Contact",
    email: "trade@example.test",
    phone: "9000000000",
    businessType: "EXPORTER",
    annualVolumeKg: 5000,
    varieties: ["ROYAL_DELICIOUS"],
    deliveryCity: "Testville",
    deliveryState: "Test State",
    deliveryPincode: "110001",
  });
  expect(response.status()).toBe(201);
  const body = await response.json();
  expect(Object.keys(body)).toEqual(["inquiryNumber"]);
  await expectFailedAlert(context, companyName, body.inquiryNumber);
});

test("the email log clean-up answers only the cron secret", async ({ request }) => {
  const call = (headers?: Record<string, string>) => request.get("/api/cron/email-log", { headers, maxRedirects: 0 });
  expect((await call()).status()).toBe(401);
  expect((await call({ authorization: "Bearer wrong" })).status()).toBe(401);
  expect((await request.get(`/api/cron/email-log?secret=${E2E_CRON_SECRET}`)).status()).toBe(401);

  const response = await call({ authorization: `Bearer ${E2E_CRON_SECRET}` });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  // Every email here is new, so none is emptied.
  expect(await response.json()).toEqual({ blanked: 0 });
});
