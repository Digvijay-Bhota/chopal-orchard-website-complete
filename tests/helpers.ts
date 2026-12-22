import type { BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { E2E_SECRET } from "../playwright.config";

/** Sets a session cookie signed with the fake test secret. */
export async function signInAs(context: BrowserContext, role = "ADMIN") {
  const value = await encode({ token: { role }, secret: E2E_SECRET });
  await context.addCookies([{ name: "next-auth.session-token", value, url: "http://localhost:3123" }]);
}
