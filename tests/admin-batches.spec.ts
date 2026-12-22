import { test, expect, Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Harvest batches. The APIs are stubbed, so no database is needed.

async function stubBatches(page: Page) {
  const list: any[] = [];
  const sent: any[] = [];
  const asked: string[] = [];
  await page.route("**/api/products", (route) => route.fulfill({ json: [{ id: "p1", name: "Test Apple" }] }));
  await page.route(/\/api\/admin\/batches(\/[^/?]+)?(\?.*)?$/, (route) => {
    const method = route.request().method();
    if (method === "GET") {
      asked.push(new URL(route.request().url()).search);
      return route.fulfill({ json: { items: list, total: list.length, page: 1, pageSize: 20 } });
    }
    const body = route.request().postDataJSON();
    sent.push({ method, path: new URL(route.request().url()).pathname, ...body });
    if (body.batchCode.toUpperCase() === "TAKEN") {
      return route.fulfill({
        status: 409,
        json: { error: "That batch code is already used. Choose a different one.", field: "batchCode" },
      });
    }
    const batch = {
      ...body,
      id: "b1",
      batchCode: body.batchCode.toUpperCase(),
      product: { name: "Test Apple" },
      harvestDate: `${body.harvestDate}T00:00:00.000Z`,
      packedDate: `${body.packedDate}T00:00:00.000Z`,
      pickedBy: body.pickedBy ? [body.pickedBy] : [],
      images: body.images ?? [],
    };
    list.splice(0, 1, batch);
    return route.fulfill({ json: batch });
  });
  return { sent, asked };
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("a batch is created, then edited", async ({ page }) => {
  const { sent } = await stubBatches(page);
  await page.goto("/admin/batches");
  await expect(page.getByText("No batches yet.")).toBeVisible();

  await page.getByText("Add a batch").click();
  const add = page.locator("details");
  await expect(add.getByText("Private records (customers do not see these)")).toBeVisible();
  await add.getByLabel("Batch code").fill("taken");
  await add.getByLabel("Product").selectOption("p1");
  await add.getByLabel("Harvest date").fill("2026-09-10");
  await add.getByLabel("Tree block").fill("Block A");
  await add.getByLabel("Farmer name").fill("Test Farmer");
  await add.getByLabel("Altitude in metres").fill("2000");
  await add.getByLabel("Packed date").fill("2026-09-11");
  await add.getByLabel("Packed by").fill("Test Packer");
  expect(await sideways(page)).toBeLessThanOrEqual(0);

  await add.getByRole("button", { name: "Create batch" }).click();
  await expect(add.getByLabel("Batch code")).toBeFocused();
  await expect(add.getByLabel("Batch code")).toHaveAccessibleDescription(/already used/);
  await expect(add.getByLabel("Tree block")).toHaveValue("Block A");

  await add.getByLabel("Batch code").fill("test-a1");
  await add.getByRole("button", { name: "Create batch" }).click();
  await expect(page.getByText("Batch TEST-A1 saved.")).toBeVisible();
  const card = page.locator("article");
  await expect(card.getByRole("heading", { name: "TEST-A1" })).toBeVisible();
  await expect(card.getByText("Not checked")).toBeVisible();
  await expect(card.getByText(/10 Sept?,? 2026/)).toBeVisible();
  expect(sent[1]).toMatchObject({
    method: "POST",
    productId: "p1",
    altitudeMeters: 2000,
    coldStorageDays: 0,
    isVerified: false,
  });
  expect(sent[1]).not.toHaveProperty("images");

  await page.getByRole("button", { name: "Edit batch TEST-A1" }).click();
  const edit = page.locator("#edit-batch");
  await expect(edit.getByLabel("Harvest date")).toHaveValue("2026-09-10");
  await edit.getByLabel("Batch code").fill("TEST-A2");
  await expect(edit.getByText("Boxes already labelled TEST-A1 will not be found.")).toBeVisible();
  await edit.getByLabel(/customers will see “Verified harvest batch”/).check();
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await edit.getByRole("button", { name: "Save batch" }).click();

  await expect(card.getByText("Checked", { exact: true })).toBeVisible();
  expect(sent[2]).toMatchObject({ method: "PUT", path: "/api/admin/batches/b1", batchCode: "TEST-A2", isVerified: true });
  await expect(page.getByRole("link", { name: "Try “Trace your box”" })).toHaveAttribute("href", "/#traceability");
});

test("search and product filter go to the server", async ({ page }) => {
  const { asked } = await stubBatches(page);
  await page.goto("/admin/batches");

  const search = page.getByRole("search");
  await search.getByLabel("Batch code").fill("test");
  await search.getByLabel("Product").selectOption("p1");
  await search.getByRole("button", { name: "Search" }).click();
  await expect.poll(() => asked.at(-1)).toBe("?q=test&productId=p1");
  await expect(page.getByText("No batches match.")).toBeVisible();
});

test("the admin menu has no sideways scroll", async ({ page }) => {
  await stubBatches(page);
  await page.goto("/admin/batches");
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Batches" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link")).toHaveCount(6);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});
