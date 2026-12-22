import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { test, expect, APIRequestContext } from "@playwright/test";
import { signInAs } from "./helpers";

// Every admin page is found on disk. Add new admin APIs to the list by hand.

const ADMIN_API: [method: string, path: string][] = [
  ["GET", "/api/admin/dashboard"],
  ["POST", "/api/orders"],
  ["POST", "/api/orders/export"],
  ["GET", "/api/admin/orders/x"],
  ["GET", "/api/admin/bookings"],
  ["PATCH", "/api/admin/bookings/x"],
  ["GET", "/api/admin/enquiries"],
  ["PATCH", "/api/admin/enquiries/x"],
  ["PATCH", "/api/orders/x"],
  ["PATCH", "/api/orders/x/delivery"],
  ["POST", "/api/products"],
  ["PUT", "/api/products"],
  ["DELETE", "/api/products?id=x"],
  ["PATCH", "/api/admin/products/x/stock"],
  ["GET", "/api/admin/batches"],
  ["POST", "/api/admin/batches"],
  ["PUT", "/api/admin/batches/x"],
  ["POST", "/api/notifications"],
];

const appDir = join(__dirname, "..", "app");

function pagesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pagesIn(path);
    return entry.name === "page.tsx" ? ["/" + relative(appDir, dir).replace(/\[.*?\]/g, "x")] : [];
  });
}

const adminPages = pagesIn(join(appDir, "admin")).filter((url) => url !== "/admin/login");

async function expectPagesRefused(request: APIRequestContext) {
  expect(adminPages).toContain("/admin/dashboard");
  for (const url of adminPages) {
    const response = await request.get(url, { maxRedirects: 0 });
    expect(response.status(), url).toBe(307);
    expect(new URL(response.headers().location, "http://localhost").pathname, url).toBe("/admin/login");
  }
  // The page they are sent to must load, not redirect again.
  expect((await request.get("/admin/login", { maxRedirects: 0 })).status()).toBe(200);
}

async function expectApisRefused(request: APIRequestContext, status: number) {
  for (const [method, path] of ADMIN_API) {
    const response = await request.fetch(path, { method, data: {} });
    expect(response.status(), `${method} ${path}`).toBe(status);
  }
}

test("a logged-out visitor is refused", async ({ request }) => {
  await expectPagesRefused(request);
  await expectApisRefused(request, 401);
});

test("a signed-in customer is refused", async ({ context }) => {
  await signInAs(context, "CUSTOMER");
  await expectPagesRefused(context.request);
  await expectApisRefused(context.request, 403);
});
