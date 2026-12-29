import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

// Only the synthetic, restored Compose workspace on a hosted CI runner.
assert.equal(process.env.SV_RUNNER, "github-hosted");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const requests = [];
  page.on("request", request => {
    if (request.url().endsWith("/audio")) requests.push(request.url());
  });
  const response = await page.request.post("http://127.0.0.1:5217/api/account/login", {
    headers: { "X-SoundVault": "1" },
    data: { name: "owner", password: process.env.SV_TEST_PASSWORD },
  });
  assert.equal(response.status(), 204);
  await page.goto("http://127.0.0.1:3000");
  await page.locator("nav").getByText("Server Library").click();
  const row = page.getByRole("article").filter({ hasText: "clip.wav" });
  await expect(row).toBeVisible();
  assert.equal(requests.length, 0);
  await page.getByLabel("Preview volume").fill("0");
  await row.getByRole("button", { name: /^Play / }).click();
  await expect(page.getByText("Playing preview")).toBeVisible();
  await page.getByLabel("Pause preview").click();
  await page.getByLabel("Seek audio").fill("1");
  await expect(page.locator("audio")).toHaveJSProperty("currentTime", 1);
  await expect.poll(() => page.locator("canvas").evaluate(canvas =>
    canvas.getContext("2d").getImageData(0, 30, 1, 1).data[3]
  )).toBe(255);
  assert.equal(requests.length, 1);
} finally {
  await browser.close();
}
