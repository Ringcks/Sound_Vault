import { test, expect } from "@playwright/test";

function pulse(name: string) {
  // Two seconds of PCM with a single transient to distinguish decoded peaks from a flat line.
  const buffer = Buffer.alloc(16044, 128);
  Buffer.from(
    "524946460000000057415645666d74201000000001000100401f0000401f0000010008006461746100000000",
    "hex",
  ).copy(buffer);
  buffer.writeUInt32LE(16036, 4);
  buffer.writeUInt32LE(16000, 40);
  buffer[4044] = 240;
  return { name, mimeType: "audio/wav", buffer };
}
test("one player decodes actual peaks, seeks and switches between local clips", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Open Audio Library").click();
  await page.locator("input[type=file]").setInputFiles([pulse("first.wav"), pulse("second.wav")]);
  const audio = page.locator("audio");
  await expect(audio).toHaveCount(1);
  await expect
    .poll(() =>
      page.locator("canvas").evaluate((c: HTMLCanvasElement) => {
        const ctx = c.getContext("2d")!;
        return [ctx.getImageData(360, 30, 1, 1).data[3], ctx.getImageData(720, 30, 1, 1).data[3]];
      }),
    )
    .toEqual([255, 0]);
  await page.getByLabel("Seek audio").fill("1");
  await expect(audio).toHaveJSProperty("currentTime", 1);
  await page.getByLabel("Preview volume").fill("0");
  await expect(audio).toHaveJSProperty("volume", 0);
  const src = await audio.getAttribute("src");
  await page.getByLabel("Next clip").click();
  await expect(audio).not.toHaveAttribute("src", src!);
  await expect(audio).toHaveJSProperty("volume", 0);
  await expect(page.getByText("Playing preview")).toBeVisible();
  await page.getByLabel("Pause preview").click();
  await page.getByLabel("Previous clip").click();
  await expect(audio).toHaveAttribute("src", src!);
});
test("compact navigation and light preference work on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Navigation").click();
  await page.locator("nav").getByText("Settings").click();
  await page.getByRole("button", { name: /^Light/ }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-soundvault-theme", "light");
  await page.getByText("Open Audio Library").click();
  await page.getByText("Old Wooden Door Creak").click();
  await expect(page.getByText("Asset inspector")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
test("large imports limit rendered rows and search the entire library", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Open Audio Library").click();
  await page
    .locator("input[type=file]")
    .setInputFiles(Array.from({ length: 105 }, (_, i) => pulse("sample-" + i + ".wav")));
  await expect(page.locator("tbody tr")).toHaveCount(100);
  await expect(page.locator("audio")).toHaveCount(1);
  await page.getByRole("searchbox").fill("Wooden Door");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("searchbox").clear();
  await page.getByText(/Show more/).click();
  await expect(page.locator("tbody tr")).toHaveCount(108);
});
