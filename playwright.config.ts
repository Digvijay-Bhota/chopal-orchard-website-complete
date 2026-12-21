import { defineConfig, devices } from "@playwright/test";

// Run `npm run build` first, then `npm run test:e2e`.
export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: { baseURL: "http://localhost:3123", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 5"] } },
  ],
  webServer: {
    command: "npm run start -- -p 3123",
    url: "http://localhost:3123",
    reuseExistingServer: false,
  },
});
