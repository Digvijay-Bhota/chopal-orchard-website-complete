import { defineConfig, devices } from "@playwright/test";

// Run `npm run build` first, then `npm run test:e2e`.

/** Fake value, used only to sign the admin cookie in browser tests. */
export const E2E_SECRET = "fake-secret-for-browser-tests-only";
export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: { baseURL: "http://localhost:3123", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 5"], viewport: { width: 360, height: 740 } } },
  ],
  webServer: {
    // The preload swaps the database for made-up products held in memory.
    command: "node -r ./tests/fake-prisma.cjs node_modules/next/dist/bin/next start -p 3123",
    url: "http://localhost:3123",
    reuseExistingServer: false,
    env: { NEXTAUTH_SECRET: E2E_SECRET, NEXTAUTH_URL: "http://localhost:3123" },
  },
});
