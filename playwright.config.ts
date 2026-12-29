import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3217";
const testApi = process.env.SOUNDVAULT_TEST_API === "1";
const databaseTest = process.env.SOUNDVAULT_BROWSER_FIXTURE === "1";
const apiURL = "http://127.0.0.1:5217";

export default defineConfig({
  testDir: "./tests",
  testMatch: databaseTest ? "**/full-stack.spec.ts" : "**/*.spec.ts",
  testIgnore: databaseTest ? [] : ["**/full-stack.spec.ts", ...(testApi ? [] : ["**/server-projects.spec.ts"])],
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
    ...(testApi && !databaseTest
      ? [
          {
            command: "dotnet run --project backend/SoundVault.Api -c Release --no-build --no-launch-profile",
            // Never inherit a developer's persistent database for browser fixtures.
            env: { ASPNETCORE_URLS: apiURL, FrontendOrigin: baseURL, ConnectionStrings__SoundVault: "" },
            url: apiURL + "/api/projects",
            reuseExistingServer: false,
          },
        ]
      : []),
  ],
});
