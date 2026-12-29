import { expect, test } from "@playwright/test";

function wav(name: string) {
  const buffer = Buffer.alloc(16044, 128);
  Buffer.from("524946460000000057415645666d74201000000001000100401f0000401f0000010008006461746100000000", "hex").copy(buffer);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  return { name, mimeType: "audio/wav", buffer };
}

test("server clips survive reload, stream, filter and delete independently of local clips", async ({ page }) => {
  test.setTimeout(60000);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (["http://127.0.0.1:3217", "http://127.0.0.1:5217"].includes(url.origin)) return route.continue();
    return route.abort();
  });
  await page.goto("/");
  const tab = (name: string) => page.locator("nav").getByText(name).click();
  await tab("Game Projects");
  await page.getByLabel("Server project name").fill("Cavern");
  await page.getByText("Create server project").click();
  await expect(page.getByRole("listitem").filter({ hasText: "Cavern" })).toBeVisible();
  await tab("Server Library");
  const files = page.locator('input[type=file]');
  await expect(files).toBeEnabled();
  await files.setInputFiles([wav("water.wav"), wav("steps.wav")]);
  const rows = page.getByRole("article");
  await expect(rows).toHaveCount(2);
  const audio = rows.first().locator("audio");
  await expect(audio).toHaveJSProperty("duration", 2);
  await audio.evaluate(async (el: HTMLAudioElement) => {
    await el.play();
    el.pause();
    el.currentTime = 1;
  });
  await expect(audio).toHaveJSProperty("currentTime", 1);
  await page.getByLabel("Select water").check();
  await page.getByLabel("Select steps").check();
  await page.getByText("Edit selected (2)").click();
  await page.getByLabel("Clip project").selectOption({ label: "Cavern" });
  await page.getByLabel("Clip category").fill("Foley");
  await page.getByLabel("Replace tags").fill("stone, echo");
  await page.getByText("Save changes").click();
  await expect(rows.filter({ hasText: "Foley" })).toHaveCount(2);
  await rows.filter({ hasText: "water" }).getByText("Edit").click();
  await page.getByLabel("Clip name").fill("Drip");
  await page.getByText("Save changes").click();
  await expect(page.getByText("Drip", { exact: true })).toBeVisible();
  await page.reload();
  await tab("Server Library");
  await page.getByLabel("Search server").fill("drip");
  await page.getByLabel("Filter category").fill("Foley");
  await page.getByLabel("Filter tag").fill("stone");
  await page.getByLabel("Filter project").selectOption({ label: "Cavern" });
  await page.getByText("Apply filters").click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Drip");
  await page.getByText("Reset", { exact: true }).click();
  await expect(rows).toHaveCount(2);
  await page.getByLabel("Select Drip").check();
  await page.getByLabel("Select steps").check();
  page.once("dialog", dialog => dialog.accept());
  await page.getByText("Delete selected").click();
  await expect(page.getByText(/No clips on this page/)).toBeVisible();
  await tab("Audio Library");
  await expect(page.locator("tbody tr")).toHaveCount(3);
});
