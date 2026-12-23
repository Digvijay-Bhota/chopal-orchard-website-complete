import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { test, expect, APIRequestContext } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { E2E_SECRET } from "../playwright.config";
import { signInAs } from "./helpers";

// Every admin page is found on disk. Add new admin APIs to the list by hand.

const ADMIN_API: [method: string, path: string][] = [
  ["GET", "/api/admin/dashboard"],
  ["POST", "/api/orders"],
  ["POST", "/api/orders/export"],
  ["GET", "/api/admin/orders/x"],
  ["POST", "/api/admin/orders/x/cancel"],
  ["POST", "/api/admin/orders/x/refund"],
  ["GET", "/api/admin/bookings"],
  ["PATCH", "/api/admin/bookings/x"],
  ["GET", "/api/admin/stays"],
  ["PATCH", "/api/admin/stays/x"],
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
  ["GET", "/api/admin/reviews"],
  ["PATCH", "/api/admin/reviews/x"],
  ["DELETE", "/api/admin/reviews/x"],
  ["GET", "/api/admin/emails"],
  ["POST", "/api/admin/emails"],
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

async function expectPagesRefused(request: APIRequestContext, headers?: Record<string, string>) {
  expect(adminPages).toContain("/admin/dashboard");
  for (const url of adminPages) {
    const response = await request.get(url, { maxRedirects: 0, headers });
    expect(response.status(), url).toBe(307);
    expect(new URL(response.headers().location, "http://localhost").pathname, url).toBe("/admin/login");
  }
  // The page they are sent to must load, not redirect again.
  expect((await request.get("/admin/login", { maxRedirects: 0 })).status()).toBe(200);
}

async function expectApisRefused(request: APIRequestContext, status: number, headers?: Record<string, string>) {
  for (const [method, path] of ADMIN_API) {
    const response = await request.fetch(path, { method, data: {}, headers });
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

// One flips a character of a good cookie, the other is signed with the wrong secret.
for (const kind of ["tampered", "forged"]) {
  test(`a ${kind} session cookie is refused`, async ({ context }) => {
    const secret = kind === "forged" ? "another-made-up-secret" : E2E_SECRET;
    let value = await encode({ token: { role: "ADMIN" }, secret });
    if (kind === "tampered") {
      const middle = Math.floor(value.length / 2);
      value = value.slice(0, middle) + (value[middle] === "A" ? "B" : "A") + value.slice(middle + 1);
    }
    await context.addCookies([{ name: "next-auth.session-token", value, url: "http://localhost:3123" }]);
    await expectPagesRefused(context.request);
    await expectApisRefused(context.request, 401);
  });
}

// A header Next.js uses internally must not skip the protection when a visitor sends it.
test("x-middleware-subrequest does not skip the protection", async ({ request }) => {
  for (const name of ["middleware", "src/middleware", "proxy", "src/proxy"]) {
    for (const value of [name, Array(5).fill(name).join(":")]) {
      const headers = { "x-middleware-subrequest": value };
      await expectPagesRefused(request, headers);
      await expectApisRefused(request, 401, headers);
    }
  }
});
