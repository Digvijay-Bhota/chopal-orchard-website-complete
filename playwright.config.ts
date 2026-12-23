import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Run `npm run build` first, then `npm run test:e2e`.

/** Fake value, used only to sign the admin cookie in browser tests. */
export const E2E_SECRET = "fake-secret-for-browser-tests-only";
export const E2E_ADMIN_PASSWORD = "made-up-password-for-tests";
export const E2E_RAZORPAY_SECRET = "fake-razorpay-secret";
export const E2E_WEBHOOK_SECRET = "fake-webhook-secret";
export const E2E_CRON_SECRET = "fake-cron-secret";
/** Where the fake Resend writes each email it is given. */
export const E2E_OUTBOX = join(tmpdir(), "chopal-e2e-outbox.jsonl");
export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3123",
    trace: "retain-on-failure",
    // The browser can look up localhost only, so it never reaches the internet; page.route still works.
    launchOptions: { args: ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost"] },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 5"], viewport: { width: 360, height: 740 } } },
  ],
  webServer: {
    // The preloads swap the database for made-up records held in memory, and cut off the network.
    command: "node -r ./tests/fake-prisma.cjs -r ./tests/fake-network.cjs node_modules/next/dist/bin/next start -p 3123",
    url: "http://localhost:3123",
    reuseExistingServer: false,
    // Made-up values only. Empty ones stop a local env file or shell from turning a real service on.
    env: {
      NEXTAUTH_SECRET: E2E_SECRET,
      NEXTAUTH_URL: "http://localhost:3123",
      E2E_ADMIN_PASSWORD,
      RAZORPAY_KEY_ID: "rzp_test_fake",
      RAZORPAY_KEY_SECRET: E2E_RAZORPAY_SECRET,
      RAZORPAY_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET,
      DATABASE_URL: "postgresql://fake:fake@127.0.0.1:1/fake",
      DIRECT_URL: "postgresql://fake:fake@127.0.0.1:1/fake",
      // Emails are answered by fake-network.cjs.
      RESEND_API_KEY: "re_fake_for_browser_tests",
      RESEND_BASE_URL: "",
      EMAIL_FROM: "Sample Shop <shop@example.test>",
      OWNER_ALERT_EMAIL: "owner@example.test",
      E2E_OUTBOX,
      CRON_SECRET: E2E_CRON_SECRET,
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      OPENWEATHERMAP_API_KEY: "",
      VISIT_REQUESTS_PAUSED: "",
      WHOLESALE_ENQUIRIES_PAUSED: "",
      // Empty is closed. Build with it empty too: the home page is made then.
      FARM_STAY_OPEN: "",
      BUSINESS_LEGAL_NAME: "",
      FSSAI_NUMBER: "",
      GSTIN: "",
      GRIEVANCE_NAME: "",
      GRIEVANCE_EMAIL: "",
      GRIEVANCE_PHONE: "",
    },
  },
});
