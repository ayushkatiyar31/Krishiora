import { defineConfig } from "@playwright/test";

const production = process.env.TEST_PRODUCTION === "1";
const port = production ? 3210 : 3000;
const baseURL = "http://localhost:" + port;

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 60000,
  reporter: "list",
  use: {
    baseURL,
    channel:
      process.env.BROWSER_CHANNEL ??
      (process.platform === "win32" ? "msedge" : undefined),
  },
  webServer: {
    env: { SITE_ORIGIN: process.env.SITE_ORIGIN ?? baseURL },
    command: production ? "npm run start -- -p 3210" : "npm run dev",
    url: baseURL,
    reuseExistingServer: !production,
    timeout: 120000,
  },
});
