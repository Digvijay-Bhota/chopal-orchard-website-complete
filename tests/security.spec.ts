import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { test, expect, Page } from "@playwright/test";
import { signInAs } from "./helpers";

// Security headers, and that the Content-Security-Policy lets the site and Razorpay Checkout work.
// Nothing leaves the machine: every outside address is answered here.

const CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
// Big enough that the browser does not round its width down to nothing when it picks from a srcset.
const PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800"/></svg>';
const ANY_ORIGIN = { "Access-Control-Allow-Origin": "*" };

const appDir = join(__dirname, "..", "app");

/** Every page found on disk under `dir`, with "x" for the changing parts of an address. */
function pagesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pagesIn(path);
    return entry.name === "page.tsx" ? ["/" + relative(appDir, dir).replace(/\[.*?\]/g, "x")] : [];
  });
}

const adminPages = pagesIn(join(appDir, "admin")).filter((url) => url !== "/admin/login");
const publicPages = [
  ...pagesIn(appDir).filter((url) => !url.startsWith("/admin") && !url.startsWith("/apples")),
  "/apples/sample-in-season",
  "/checkout/success?orderId=none",
  "/no-such-page",
];

/** Collects what the policy blocks, across every page the test opens. */
async function watchPolicy(page: Page) {
  const blocked: string[] = [];
  await page.exposeFunction("reportBlocked", (what: string) => blocked.push(what));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as any).reportBlocked(`${event.effectiveDirective} ${event.blockedURI} on ${location.pathname}`);
    });
  });
  return blocked;
}

/** Razorpay's script is fetched only once a box is chosen. Waits until it has run. */
async function openCheckout(page: Page) {
  await page.goto("/apples/sample-in-season");
  await page.getByRole("button", { name: /5 kg box/ }).click();
  await page.waitForFunction(() => (window as any).razorpayLoaded === true);
}

/** Answers the Razorpay script with a stand-in, and outside photos with a plain square. */
async function answerOutside(page: Page) {
  // A regular expression: the pattern "https://**" matches no address.
  await page.route(/^https:/, (route) =>
    route.request().resourceType() === "image"
      ? route.fulfill({ contentType: "image/svg+xml", body: PHOTO })
      : route.abort()
  );
  await page.route(CHECKOUT_SCRIPT, (route) =>
    route.fulfill({ contentType: "text/javascript", body: "window.razorpayLoaded = true;" })
  );
}

test("pages, API routes and admin pages send the security headers", async ({ context }) => {
  const expectHeaders = async (path: string, status = 200) => {
    const response = await context.request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(status);
    const headers = response.headers();
    expect(headers, path).toMatchObject({
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-frame-options": "DENY",
      "strict-transport-security": "max-age=63072000",
      "permissions-policy":
        'camera=(), microphone=(), geolocation=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")',
    });
    const policy = headers["content-security-policy"];
    for (const rule of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'"]) {
      expect(policy, path).toContain(rule);
    }
    expect(policy, path).not.toContain("unsafe-eval");
    expect(headers["x-powered-by"], path).toBeUndefined();
  };

  await expectHeaders("/");
  await expectHeaders("/api/traceability?batchCode=SAMPLE-1");
  await expectHeaders("/admin/dashboard", 307);
  await signInAs(context);
  await expectHeaders("/admin/dashboard");
});

test("the policy blocks nothing on the public pages", async ({ page }) => {
  const blocked = await watchPolicy(page);
  await answerOutside(page);
  expect(publicPages).toEqual(expect.arrayContaining(["/", "/checkout", "/checkout/success", "/privacy"]));

  for (const path of publicPages) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => (window as any).razorpayLoaded), path).toBeUndefined();
  }
  await openCheckout(page);
  expect(blocked).toEqual([]);
});

test("the policy blocks nothing on the admin pages", async ({ page }) => {
  const blocked = await watchPolicy(page);
  await answerOutside(page);
  await page.goto("/admin/login");
  await page.waitForLoadState("networkidle");

  await signInAs(page.context());
  for (const path of adminPages) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(blocked).toEqual([]);
});

test("photos from any https site and the analytics scripts are let through", async ({ page }) => {
  const blocked = await watchPolicy(page);
  await answerOutside(page);
  await page.goto("/apples/sample-in-season");
  // A pasted photo link, from a site nobody listed.
  const photo = page.locator('img[src^="https://images.example.test/"]').first();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // Vercel serves these on the site's own address. `next start` does not have them.
  for (const src of ["/_vercel/insights/script.js", "/_vercel/speed-insights/script.js"]) {
    await expect(page.locator(`script[src="${src}"]`)).toBeAttached();
  }
  await page.waitForLoadState("networkidle");
  expect(blocked).toEqual([]);
});

test("Razorpay Checkout can load, open its window and call home", async ({ page }) => {
  const blocked = await watchPolicy(page);
  const reached: string[] = [];
  await answerOutside(page);
  await page.route("https://*.razorpay.com/stand-in/**", (route) => {
    reached.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: "text/html", headers: ANY_ORIGIN, body: "<p>Stand-in</p>" });
  });
  await openCheckout(page);

  await page.evaluate(async () => {
    const frame = document.createElement("iframe");
    frame.name = "pay";
    frame.src = "https://api.razorpay.com/stand-in/window";
    await new Promise((done) => {
      frame.onload = done;
      document.body.append(frame);
    });

    await fetch("https://api.razorpay.com/stand-in/api");
    await fetch("https://lumberjack.razorpay.com/stand-in/telemetry", { method: "POST", body: "{}" });
    navigator.sendBeacon("https://lumberjack.razorpay.com/stand-in/beacon", "{}");

    const form = document.createElement("form");
    form.method = "post";
    form.action = "https://api.razorpay.com/stand-in/form";
    form.target = "pay";
    document.body.append(form);
    form.submit();
  });

  await expect.poll(() => reached).toEqual(
    expect.arrayContaining(["/stand-in/window", "/stand-in/api", "/stand-in/telemetry", "/stand-in/form"])
  );
  expect(blocked).toEqual([]);
});

test("scripts, frames, calls and forms for another site are blocked", async ({ page }) => {
  const blocked = await watchPolicy(page);
  await answerOutside(page);
  const reached: string[] = [];
  await page.route("https://other.example.test/**", (route) => {
    reached.push(route.request().url());
    return route.fulfill({ contentType: "text/javascript", body: "window.otherRan = true;" });
  });
  await page.goto("/");

  await page.evaluate(() => {
    const script = document.createElement("script");
    script.src = "https://other.example.test/script.js";
    const frame = document.createElement("iframe");
    frame.src = "https://other.example.test/frame";
    document.body.append(script, frame);
    fetch("https://other.example.test/call").catch(() => {});
    const form = document.createElement("form");
    form.method = "post";
    form.action = "https://other.example.test/form";
    document.body.append(form);
    form.submit();
  });

  for (const rule of ["script-src-elem", "frame-src", "connect-src", "form-action"]) {
    await expect.poll(() => blocked.some((entry) => entry.startsWith(`${rule} `)), rule).toBe(true);
  }
  expect(reached).toEqual([]);
  expect(await page.evaluate(() => (window as any).otherRan)).toBeUndefined();
});

test("the old notifications address is gone", async ({ context }) => {
  expect((await context.request.post("/api/notifications", { data: {} })).status()).toBe(404);
  await signInAs(context);
  expect((await context.request.post("/api/notifications", { data: {} })).status()).toBe(404);
  expect((await context.request.get("/api/notifications")).status()).toBe(404);
});
