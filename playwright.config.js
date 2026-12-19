const { defineConfig, devices } = require("@playwright/test");

const BASE_URL = process.env.BASE_URL || "http://localhost:8765";

module.exports = defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: process.env.CI ? [["html", { open: "never" }], ["list"]] : "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: process.env.CI ? "retain-on-failure" : "off",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  // ローカル実行時のみサーバを起動。BASE_URL が外部 (本番) を指す時はスキップ。
  webServer: BASE_URL.startsWith("http://localhost")
    ? {
        command: "python3 -m http.server 8765 --directory public",
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 15_000,
      }
    : undefined,
});
