import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 45000,
  workers: 1,
  use: {
    baseURL: process.env.DASHBOARD_URL || "http://127.0.0.1:4317/",
    channel: process.env.CHROME_CHANNEL || "chrome",
    headless: true,
    viewport: { width: 1440, height: 1000 },
  },
  webServer: process.env.DASHBOARD_URL
    ? undefined
    : {
        command: "npm run preview -- --port 4317 --strictPort",
        url: "http://127.0.0.1:4317/",
        reuseExistingServer: true,
      },
});
