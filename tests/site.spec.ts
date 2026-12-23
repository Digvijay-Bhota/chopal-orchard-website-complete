import { test, expect } from "@playwright/test";
import { AppleVariety } from "@prisma/client";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/products", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/weather", (route) => route.fulfill({ status: 503, json: {} }));
});

test("every public page has its own title and fits the screen", async ({ page }) => {
  const titles = new Set<string>();
  for (const path of ["/", "/track", "/contact", "/shipping", "/refund", "/privacy", "/terms"]) {
    await page.goto(path);
    titles.add(await page.title());
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  expect(titles.size).toBe(7);
});

test("privacy and terms cover what the shop does", async ({ page }) => {
  await page.goto("/privacy");
  for (const topic of [/review/i, /saved apples/i, /visit request/i, /analytics/i, /email/i]) {
    await expect(page.locator("main")).toContainText(topic);
  }
  await page.goto("/terms");
  for (const topic of [/review/i, /visit request/i]) {
    await expect(page.locator("main")).toContainText(topic);
  }
});

test("home sections are in order", async ({ page }) => {
  await page.goto("/");
  const ids = await page.locator("main > section[id]").evaluateAll((nodes) => nodes.map((n) => n.id));
  expect(ids).toEqual(["our-apples", "how-it-works", "our-story", "orchard", "varieties", "visit-us", "farm-stay", "b2b", "send-a-word"]);
});

test("a visitor's note goes into the WhatsApp message", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#send-a-word");
  await section.getByLabel("Your message").fill("Please show the blossom in spring.");
  await expect(section.getByRole("link", { name: "Send on WhatsApp" })).toHaveAttribute(
    "href",
    `https://wa.me/917626998813?text=${encodeURIComponent("Hi! Please show the blossom in spring.")}`
  );
});

test("a photo opens large on a tap and closes again", async ({ page }) => {
  await page.goto("/");
  const large = page.locator("dialog[open]");
  await page.getByRole("button", { name: "See larger: Apple trees on a hillside in Chopal, bare for winter" }).click();
  await expect(large.locator('img[src="/photos/apple-trees-1280.webp"]')).toBeVisible();
  await large.getByRole("button", { name: "Close" }).click();
  await expect(large).toHaveCount(0);
});

test("the phone menu opens, closes with Escape and follows links", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "the menu button is for small screens");
  await page.goto("/");
  const button = page.getByRole("button", { name: "Menu" });

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");

  await button.click();
  await page.locator("#site-menu").getByRole("link", { name: "Track my order" }).click();
  await expect(page).toHaveURL(/\/track$/);
  await expect(page.locator("#site-menu")).toHaveCount(0);
});

test("an empty shop says so", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("No apples are listed right now.")).toBeVisible();
});

test("a failed product load can be retried", async ({ page }) => {
  let fail = true;
  await page.route("**/api/products", (route) =>
    route.fulfill(fail ? { status: 500, json: {} } : { json: [] })
  );
  await page.goto("/");
  await expect(page.getByText("We could not load our apples.")).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No apples are listed right now.")).toBeVisible();
});

test("a wholesale enquiry cannot list more varieties than there are", async ({ request }, info) => {
  const response = await request.post("/api/b2b", {
    headers: { "x-real-ip": `e2e-b2b-${info.project.name}` },
    data: { varieties: Array(Object.keys(AppleVariety).length + 1).fill("FUJI") },
  });
  expect(response.status()).toBe(400);
  expect((await response.json()).error).toBe("Choose from the listed varieties");
});

test("a traced box shows the variety as a readable name", async ({ page }) => {
  await page.goto("/");
  const trace = page.locator("#traceability");
  await trace.getByLabel("Batch code").fill("sample-1");
  await trace.getByRole("button", { name: "Check" }).click();
  await expect(trace.getByRole("heading", { name: "Sample Apple (SAMPLE-1)" })).toBeVisible();
  await expect(trace.getByText("Golden Delicious", { exact: true })).toBeVisible();
});

test("with no business details set, none are shown and both forms are there", async ({ page }) => {
  for (const path of ["/", "/contact"]) {
    await page.goto(path);
    for (const text of [/FSSAI/, /GSTIN/, /Grievance/, /Legal name/]) {
      await expect(page.locator("body")).not.toContainText(text);
    }
  }
  await page.goto("/");
  await expect(page.locator("#visit-us").getByRole("button", { name: "Request visit" })).toBeVisible();
  await expect(page.locator("#b2b").getByRole("button", { name: "Send enquiry" })).toBeVisible();
});

test("a shop apple without its own photo shows the variety photo, with credit", async ({ page }) => {
  const product = {
    id: "p1", slug: "gala", name: "Gala", variety: "GALA", tagline: "Sample", description: "Sample",
    pricePerKg: 250, comparePrice: null, stockKg: 100, isAvailable: true, isPreOrder: false,
    preOrderOpens: null, preOrderCloses: null, harvestStart: null, harvestEnd: null, images: [],
  };
  await page.route("**/api/products", (route) => route.fulfill({ json: [product] }));
  await page.goto("/");
  const shop = page.locator("#our-apples");
  await expect(shop.getByRole("button", { name: /10 kg box/ })).toBeVisible();
  await expect(shop.getByText("Shows the variety, not our own fruit.")).toBeVisible();
  await expect(shop.getByRole("link", { name: "Ivar Leidus" })).toBeVisible();
  await expect(shop.getByRole("link", { name: "CC BY-SA 4.0" })).toBeVisible();
});

test("a variety with no photo of its own says which apple its stand-in shows", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("#varieties").getByRole("listitem");
  for (const [name, shown] of [
    ["Chinese Golden", "Golden Delicious"],
    ["Super Chief", "Red Chief"],
    ["Scarlet Spur", "Oregon Spur"],
  ]) {
    const card = cards.filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(card.getByText(`Photo shows ${shown}, not ${name}.`)).toBeVisible();
    await expect(card.getByRole("button", { name: `See larger: ${shown} apples` })).toBeVisible();
  }
});
