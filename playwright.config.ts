import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3217";
const databaseTest = process.env.SOUNDVAULT_BROWSER_FIXTURE === "1";

export default defineConfig({
  testDir: "./tests",
  testMatch: databaseTest ? ["**/full-stack.spec.ts", "**/server-projects.spec.ts"] : "**/*.spec.ts",
  testIgnore: databaseTest ? [] : ["**/full-stack.spec.ts", "**/server-projects.spec.ts"],
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3217",
      url: baseURL,
      reuseExistingServer: false,
    },

  ],
});

