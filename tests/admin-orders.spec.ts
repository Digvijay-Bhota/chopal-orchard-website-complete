import { readFile } from "node:fs/promises";
import { test, expect, Page, Request } from "@playwright/test";
import { signInAs } from "./helpers";

// The admin pages are real; their APIs are stubbed, so no database is needed.

const order = {
  id: "o1",
  orderNumber: "CHP-ORD-1-TEST",
  status: "PROCESSING",
  paymentStatus: "COMPLETED",
  refundRequired: false,
  total: "500",
  subtotal: "500",
  shippingCost: "0",
  tax: "0",
  guestName: "Test Buyer",
  guestEmail: "buyer@example.com",
  guestPhone: "9000000000",
  shippingName: "Test Receiver",
  shippingAddress: "1 Test Road",
  shippingCity: "Testville",
  shippingState: "Test State",
  shippingPincode: "110001",
  shippingPhone: "9000000000",
  notes: "Internal note",
  paymentId: "pay_test",
  createdAt: "2026-01-01T10:00:00.000Z",
  items: [
    { id: "i1", batchCode: "BATCH-TEST-1", quantityKg: "5", unitPrice: "100", totalPrice: "500", product: { name: "Test Apple" } },
  ],
};

type Asked = Record<string, string>;

/** The filled-in fields of a search sent in a request body. */
const searchIn = (request: Request): Asked =>
  Object.fromEntries(Object.entries(request.postDataJSON() as Asked).filter(([, value]) => value));

/** Answers the list API like the server would and records what was asked. */
async function stubOrders(page: Page, total = 45) {
  const asked: Asked[] = [];
  await page.route("**/api/orders", (route) => {
    const search = searchIn(route.request());
    asked.push(search);
    const current = Number(search.page ?? 1);
    const matches = search.q === "nobody" ? 0 : total;
    const orders = matches && current <= Math.ceil(matches / 20) ? [order] : [];
    return route.fulfill({ json: { orders, total: matches, page: current, pageSize: 20 } });
  });
  return asked;
}

const lastAsked = (asked: Asked[]) => () => asked.at(-1);

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("filters go into the URL, the search text only into the request body", async ({ page }) => {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url(), request.headers().referer ?? ""));
  page.on("framenavigated", (frame) => urls.push(frame.url()));
  const asked = await stubOrders(page);
  await page.goto("/admin/orders");
  await expect(page.getByText("45 orders")).toBeVisible();

  await page.getByLabel("Search").fill("90000 00000");
  await page.getByRole("button", { name: "Search" }).click();
  await expect.poll(lastAsked(asked)).toEqual({ q: "90000 00000" });

  await page.getByLabel("Status", { exact: true }).selectOption("to-ship");
  await page.getByLabel("From date").fill("2026-12-01");
  await page.getByLabel("To date").fill("2026-12-22");
  const filters = { status: "to-ship", from: "2026-12-01", to: "2026-12-22" };
  await expect.poll(lastAsked(asked)).toEqual({ q: "90000 00000", ...filters });
  await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual(filters);

  // Turning the page keeps the search.
  await page.getByRole("button", { name: "Next" }).click();
  await expect.poll(lastAsked(asked)).toEqual({ q: "90000 00000", ...filters, page: "2" });
  // A new search starts again from page 1.
  await page.getByLabel("Search").fill("90000 00001");
  await page.getByRole("button", { name: "Search" }).click();
  await expect.poll(lastAsked(asked)).toEqual({ q: "90000 00001", ...filters });
  await expect(page).not.toHaveURL(/page=/);

  // A reload keeps the filters but forgets the search text.
  await page.reload();
  await expect(page.getByLabel("Search")).toHaveValue("");
  await expect(page.getByLabel("Status", { exact: true })).toHaveValue("to-ship");
  await expect(page.getByLabel("From date")).toHaveValue("2026-12-01");

  await page.goBack();
  await expect(page).toHaveURL(/page=2/);
  await page.goBack();
  await expect(page).not.toHaveURL(/page=/);
  await expect(page.getByLabel("To date")).toHaveValue("2026-12-22");
  await page.goBack();
  await expect(page.getByLabel("To date")).toHaveValue("");

  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);
  await expect(page.getByLabel("Search")).toHaveValue("");
  await expect.poll(lastAsked(asked)).toEqual({});

  expect(urls.length).toBeGreaterThan(0);
  expect(urls.filter((url) => /90000|[?&]q=/.test(url))).toEqual([]);
});

test("a search is cleared, and an old link loses its search text", async ({ page }) => {
  const asked = await stubOrders(page);
  await page.goto("/admin/orders?q=9000000000&status=refund&page=2");
  await expect(page).toHaveURL(/\/admin\/orders\?status=refund&page=2$/);
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  expect(asked.every((search) => !search.q)).toBe(true);

  await page.goto("/admin/orders");
  await page.getByLabel("Search").fill("asha");
  await page.getByRole("button", { name: "Search" }).click();
  await expect.poll(lastAsked(asked)).toEqual({ q: "asha" });
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByLabel("Search")).toHaveValue("");
  await expect.poll(lastAsked(asked)).toEqual({});
});

test("the order search cannot be sent in a URL", async ({ context }) => {
  for (const path of ["/api/orders?q=x", "/api/orders/export?q=x"]) {
    expect((await context.request.get(path)).status(), path).toBe(405);
  }
  const response = await context.request.post("/api/orders", { data: { page: "0" } });
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: "Unknown page." });
});

test("pages can be turned, and a page past the end is not a dead end", async ({ page }) => {
  const asked = await stubOrders(page);
  await page.goto("/admin/orders?status=refund");

  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  await expect(page).toHaveURL(/status=refund&page=2/);
  await expect.poll(lastAsked(asked)).toEqual({ status: "refund", page: "2" });

  await page.goto("/admin/orders?page=9");
  await page.getByRole("button", { name: "Go to the last page" }).click();
  await expect(page.getByText("Page 3 of 3")).toBeVisible();
});

test("no matches and no orders read differently", async ({ page }) => {
  await stubOrders(page);
  await page.goto("/admin/orders");
  await page.getByLabel("Search").fill("nobody");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No orders match.")).toBeVisible();

  await stubOrders(page, 0);
  await page.goto("/admin/orders");
  await expect(page.getByText("No orders yet.")).toBeVisible();
});

test("a slow, older answer does not replace a newer one", async ({ page }) => {
  await page.route("**/api/orders", async (route) => {
    const { status } = searchIn(route.request());
    if (status === "PACKED") await new Promise((done) => setTimeout(done, 1000));
    const total = status === "PACKED" ? 7 : status === "SHIPPED" ? 3 : 1;
    await route.fulfill({ json: { orders: [order], total, page: 1, pageSize: 20 } }).catch(() => {});
  });
  await page.goto("/admin/orders");
  await expect(page.getByText("1 order", { exact: true })).toBeVisible();

  const slow = page.waitForRequest((request) => request.postData()?.includes("PACKED") ?? false);
  await page.getByLabel("Status", { exact: true }).selectOption("PACKED");
  await slow;
  await page.getByLabel("Status", { exact: true }).selectOption("SHIPPED");
  await expect(page.getByText("3 orders")).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText("3 orders")).toBeVisible();
});

test("export downloads the filtered orders, or says why not", async ({ page }) => {
  await stubOrders(page);
  const exported: Asked[] = [];
  await page.route("**/api/orders/export", (route) => {
    const search = searchIn(route.request());
    exported.push(search);
    if (!search.from) {
      return route.fulfill({ status: 400, json: { error: "Choose a shorter date range and export again." } });
    }
    return route.fulfill({
      body: "Order number\r\n",
      headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="orders-2026-12-22.csv"' },
    });
  });

  await page.goto("/admin/orders?page=2");
  await page.getByRole("button", { name: "Export CSV" }).click();
  await expect(page.getByText("Choose a shorter date range")).toBeVisible();

  await page.getByLabel("Search").fill("90000 00000");
  await page.getByLabel("From date").fill("2026-12-01");
  await expect(page.getByText("Choose a shorter date range")).toBeHidden();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("orders-2026-12-22.csv");
  expect(await readFile(await file.path(), "utf8")).toBe("Order number\r\n");
  expect(exported).toEqual([{}, { q: "90000 00000", from: "2026-12-01" }]);
});

/** Changes a field without giving the page a turn, as very quick input would. */
const setField = (id: string, value: string) => {
  const field = document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
  const proto = field instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
};

test("an export right after a change uses the new filters", async ({ page }) => {
  await stubOrders(page);
  const exported: Asked[] = [];
  await page.route("**/api/orders/export", (route) => {
    exported.push(searchIn(route.request()));
    return route.fulfill({ status: 400, json: { error: "Choose a shorter date range and export again." } });
  });
  await page.goto("/admin/orders");
  await expect(page.getByText("45 orders")).toBeVisible();
  await page.getByLabel("Search").fill("90000 00000");

  // Both in one tick, so the new date cannot have reached the URL yet.
  await page.evaluate(`
    (${setField})("order-from", "2026-12-01");
    [...document.querySelectorAll("button")].find((button) => button.textContent === "Export CSV").click();
  `);
  const error = page.getByText("Choose a shorter date range");
  await expect(error).toBeVisible();
  expect(exported).toEqual([{ q: "90000 00000", from: "2026-12-01" }]);

  // The URL catching up does not wipe what the export said; a further change does.
  await expect(page).toHaveURL(/from=2026-12-01/);
  await expect(error).toBeVisible();
  await page.getByLabel("Status", { exact: true }).selectOption("to-ship");
  await expect(error).toBeHidden();
});

test("filters reach the address while the page is still being prefetched", async ({ page }) => {
  await stubOrders(page);
  // The menu's prefetch of this page's data never arrives.
  await page.route(/_rsc=/, async (route) => {
    if (!route.request().headers()["next-router-segment-prefetch"]?.includes("__PAGE__")) await route.continue();
  });
  await page.goto("/admin/orders");
  await expect(page.getByText("45 orders")).toBeVisible();

  await page.getByLabel("Status", { exact: true }).selectOption("to-ship");
  await page.getByLabel("From date").fill("2026-12-01");
  await expect(page).toHaveURL(/\?status=to-ship&from=2026-12-01$/);
});

test("a paid order is not offered for cancelling", async ({ page }) => {
  await stubOrders(page);
  await page.goto("/admin/orders");
  const options = page.getByLabel("Update status").locator("option");
  await expect(options).toHaveText(["Select next status…", "Packed"]);
});

test("the packing slip shows what to send and hides the rest in print", async ({ page }) => {
  await stubOrders(page, 1);
  await page.route("**/api/admin/orders/o1", (route) =>
    route.fulfill({ json: { ...order, paymentStatus: "PENDING" } })
  );
  await page.goto("/admin/orders/o1/slip");

  const slip = page.locator("article");
  for (const text of ["Chopal Apple Orchard", "CHP-ORD-1-TEST", "1 January 2026", "Test Receiver", "1 Test Road", "9000000000", "Test Apple", "BATCH-TEST-1", "Total kg"]) {
    await expect(slip).toContainText(text);
  }
  for (const text of ["Internal note", "pay_test", "500", "₹", "buyer@example.com"]) {
    await expect(slip).not.toContainText(text);
  }
  const warning = page.getByText("This order has not been paid.");
  await expect(warning).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();

  await page.emulateMedia({ media: "print" });
  await expect(warning).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Admin" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Back to orders" })).toBeHidden();
  await expect(slip).toBeVisible();
});

test("order details link to the packing slip", async ({ page }) => {
  await stubOrders(page, 1);
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "View details" }).click();
  await expect(page.getByRole("link", { name: "Packing slip" })).toHaveAttribute("href", "/admin/orders/o1/slip");
});

test("filters changed quickly are all kept", async ({ page }) => {
  const asked = await stubOrders(page);
  await page.goto("/admin/orders");
  await expect(page.getByText("45 orders")).toBeVisible();

  // Different gaps, so some changes land while an earlier one is still reaching the URL.
  for (const gap of [0, 5, 10, 20, 40]) {
    await page.evaluate(async (wait) => {
      const change = async (id: string, value: string) => {
        const field = document.getElementById(id) as HTMLInputElement | HTMLSelectElement;
        const proto = field instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
        field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
        await new Promise((done) => setTimeout(done, wait));
      };
      await change("order-status", "to-ship");
      await change("order-from", "2026-12-01");
      await change("order-to", "2026-12-22");
    }, gap);
    await expect.poll(lastAsked(asked), `gap ${gap}`).toEqual({ status: "to-ship", from: "2026-12-01", to: "2026-12-22" });
    await expect(page.getByLabel("From date")).toHaveValue("2026-12-01");
    await page.getByRole("button", { name: "Clear" }).click();
    await expect.poll(lastAsked(asked)).toEqual({});
    await expect(page.getByLabel("From date")).toHaveValue("");
  }
});

/** Opens the one order's details, with the two change APIs answered by `answer`. */
async function openOrder(
  page: Page,
  extra: object,
  answer: (path: string, body: any) => { status?: number; json: object } = () => ({ json: { id: "o1" } })
) {
  const sent: [string, unknown][] = [];
  await page.route("**/api/orders", (route) =>
    route.fulfill({ json: { orders: [{ ...order, ...extra }], total: 1, page: 1, pageSize: 20 } })
  );
  await page.route(/\/api\/admin\/orders\/o1\/(cancel|refund)$/, (route) => {
    const path = route.request().url().split("/").pop()!;
    const body = route.request().postDataJSON();
    sent.push([path, body]);
    return route.fulfill(answer(path, body));
  });
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "View details" }).click();
  return sent;
}

const fitsScreen = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("cancelling asks first, then offers to record the refund", async ({ page }) => {
  const sent = await openOrder(page, {}, () => ({
    json: { id: "o1", status: "CANCELLED", refundRequired: true, refundReason: "Cancelled by admin" },
  }));
  const restock = page.getByRole("checkbox", { name: "Put the apples back in stock" });
  await expect(restock).not.toBeChecked();
  await expect(page.getByText("Only if the box never left.")).toBeVisible();
  expect(await fitsScreen(page)).toBe(true);

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Cancel order" }).click();
  await restock.check();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("back in stock");
    expect(dialog.message()).toContain("does not email the buyer");
    dialog.accept();
  });
  await page.getByRole("button", { name: "Cancel order" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Order cancelled." })).toContainText("tell them yourself");
  await expect(page.getByText("REFUND REQUIRED: Cancelled by admin.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel order" })).toBeHidden();
  await expect(page.getByLabel("Amount refunded (₹)")).toHaveValue("500");
  expect(sent).toEqual([["cancel", { restock: true }]]);
});

test("a refund is recorded with its reference and shown with what is left", async ({ page }) => {
  const sent = await openOrder(page, { status: "DELIVERED" }, (_, body) =>
    body.reference === "used-ref"
      ? { status: 409, json: { error: "A refund with that reference is already recorded." } }
      : {
          json: {
            id: "o1",
            refunds: [{ id: "r1", ...body, createdAt: "2026-12-23T10:00:00.000Z" }],
            secondPaymentDue: 0,
          },
        }
  );
  await expect(page.getByRole("button", { name: "Cancel order" })).toBeHidden();
  await expect(page.getByText("This only keeps a record. Make the refund in Razorpay first.")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  const amount = page.getByLabel("Amount refunded (₹)");
  await expect(amount).toHaveValue("500");
  await amount.fill("120.50");
  await page.getByLabel("Reference").fill("used-ref");
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Record refund" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "already recorded" })).toBeVisible();
  await expect(amount).toHaveValue("120.50");

  await page.getByLabel("Reference").fill(" rfnd_Sample1 ");
  await page.getByRole("button", { name: "Record refund" }).click();
  await expect(page.getByText("Refund recorded.")).toBeVisible();
  await expect(page.getByText("23 Dec 2026: ₹120.50, reference rfnd_Sample1")).toBeVisible();
  await expect(page.getByText("Left of this order's total: ₹379.50")).toBeVisible();
  await expect(amount).toHaveValue("379.5");
  await expect(page.getByLabel("Reference")).toHaveValue("");
  expect(sent[1]).toEqual(["refund", { reference: "rfnd_Sample1", amount: 120.5, extraPayment: false }]);
  expect(await fitsScreen(page)).toBe(true);
});

test("with a second payment waiting, the admin says which one was refunded", async ({ page }) => {
  const sent = await openOrder(page, { status: "DELIVERED", refundRequired: true, secondPaymentDue: 1 });
  await page.getByLabel("Reference").fill("ref-one");
  page.on("dialog", (dialog) => dialog.accept());
  // Neither is chosen for them.
  await page.getByRole("button", { name: "Record refund" }).click();
  expect(sent).toEqual([]);
  await page.getByRole("radio", { name: "The second payment" }).check();
  await expect(page.getByLabel("Amount refunded (₹)")).toHaveValue("500");
  await page.getByRole("button", { name: "Record refund" }).click();
  await expect.poll(() => sent).toEqual([["refund", { reference: "ref-one", amount: 500, extraPayment: true }]]);
});

test("a refunded or unpaid order offers neither", async ({ page }) => {
  for (const extra of [{ status: "REFUNDED", paymentStatus: "REFUNDED" }, { paymentStatus: "PENDING", status: "PENDING" }]) {
    await openOrder(page, extra);
    await expect(page.getByRole("heading", { name: "Order details" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Record refund" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Cancel order" })).toBeHidden();
    await page.unrouteAll();
  }
});
