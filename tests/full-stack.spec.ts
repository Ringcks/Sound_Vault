import { expect, test } from "@playwright/test";

function wav(name: string) {
  const buffer = Buffer.alloc(16044, 128);
  Buffer.from(
    "524946460000000057415645666d74201000000001000100401f0000401f0000010008006461746100000000",
    "hex",
  ).copy(buffer);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  // Short decaying test impulses for a visible, deterministic waveform.
  for (let i = 0; i < 16000; i++) {
    const envelope = Math.exp(-(i % 4000) / 750);
    buffer[i + 44] = 128 + Math.round(100 * envelope * Math.sin(i * 0.73));
  }
  return { name, mimeType: "audio/wav", buffer };
}

test("server clips survive reload, stream, filter and delete independently of local clips", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["http://127.0.0.1:3217", "http://127.0.0.1:5297"].includes(url.origin)) return route.continue();
    return route.abort();
  });
  const mediaRequests: string[] = [];
  page.on("request", request => {
    if (request.url().endsWith("/audio")) mediaRequests.push(request.url());
  });
  await page.goto("/");
  const tab = (name: string) => page.locator("nav").getByText(name).click();
  await tab("Game Projects");
  await page.getByLabel("Username", { exact: true }).fill("owner");
  await page.getByLabel("Password", { exact: true }).fill("Test-only!Audio42");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Server project name").fill("Cavern");
  await page.getByText("Create server project").click();
  await expect(page.getByRole("listitem").filter({ hasText: "Cavern" })).toBeVisible();
  await tab("Server Library");
  const files = page.locator("input[type=file]");
  await expect(files).toBeEnabled();
  await files.setInputFiles([wav("water.wav"), wav("steps.wav")]);
  const rows = page.getByRole("article");
  await expect(rows).toHaveCount(2);
  expect(mediaRequests).toHaveLength(0);
  await page.getByLabel("Preview volume").fill("0");
  await rows
    .first()
    .getByRole("button", { name: /^Play / })
    .click();
  const audio = page.locator("audio");
  await expect(audio).toHaveJSProperty("duration", 2);
  await expect(page.getByText("Playing preview")).toBeVisible();
  await page.getByLabel("Pause preview").click();
  await page.getByLabel("Seek audio").fill("1");
  await expect(audio).toHaveJSProperty("currentTime", 1);
  expect(mediaRequests).toHaveLength(1);
  await expect
    .poll(() =>
      page
        .locator("canvas")
        .evaluate((el: HTMLCanvasElement) => el.getContext("2d")!.getImageData(0, 30, 1, 1).data[3]),
    )
    .toBe(255);
  await page.getByLabel("Select water").check();
  await page.getByLabel("Select steps").check();
  await page.getByText("Edit selected (2)").click();
  await page.getByLabel("Clip project").selectOption({ label: "Cavern" });
  await page.getByLabel("Clip category").fill("Foley");
  await page.getByLabel("Replace tags").fill("stone, echo");
  await page.getByText("Save changes").click();
  await expect(rows.filter({ hasText: "Foley" })).toHaveCount(2);
  await page.getByLabel("Preview volume").fill("0");
  await page.getByLabel("Play preview").click();
  await page.getByLabel("Pause preview").click();
  await page.getByLabel("Seek audio").fill("0.7");
  await page.screenshot({ path: test.info().outputPath("server-library.png") });
  await tab("Settings");
  await page.getByRole("button", { name: /^Light/ }).click();
  await tab("Server Library");
  await expect(rows.filter({ hasText: "Foley" })).toHaveCount(2);
  await expect(page.locator("html")).toHaveAttribute("data-soundvault-theme", "light");
  await page.screenshot({ path: test.info().outputPath("server-light.png") });
  await rows.filter({ hasText: "water" }).getByText("Edit").click();
  await page.getByLabel("Clip name").fill("Drip");
  await page.getByText("Save changes").click();
  await expect(rows.getByText("Drip", { exact: true })).toBeVisible();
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
  const pending = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download Drip" }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe("water.wav");
  expect(await file.failure()).toBeNull();
  await page.getByLabel("Select Drip").check();
  await page.getByLabel("Select steps").check();
  await page.getByText("Delete selected").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/No clips on this page/)).toBeVisible();
  await tab("Game Projects");
  await page.getByRole("region", { name: "Server projects" }).getByText("Delete").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText("No server projects yet.")).toBeVisible();
  await tab("Audio Library");
  await expect(page.locator("tbody tr")).toHaveCount(3);
});

test("mobile invitation, viewer access and revocation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    return ["http://127.0.0.1:3217", "http://127.0.0.1:5297"].includes(url.origin)
      ? route.continue() : route.abort();
  });
  await page.goto("/");
  await page.getByLabel("Navigation").click();
  await page.locator("nav").getByText("Server Library").click();
  const workspace = page.getByRole("region", { name: "Shared workspace" });
  const signIn = async (name: string) => {
    await workspace.getByLabel("Username", { exact: true }).fill(name);
    await workspace.getByLabel("Password").fill("Test-only!Audio42");
    await workspace.getByRole("button", { name: /sign in$/i }).first().click();
  };
  await signIn("owner");
  await workspace.getByText("Members", { exact: true }).click();
  await workspace.getByLabel("New username").fill("mix.viewer");
  await workspace.getByText("Create invitation").click();
  const code = (await workspace.locator("code").innerText()).split(" · ")[1];
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await workspace.getByText("Sign out").click();
  await workspace.getByText("Use invitation or recovery code").click();
  await workspace.getByLabel("Activation code").fill(code);
  await signIn("mix.viewer");
  await expect(workspace.getByText("mix.viewer · Viewer")).toBeVisible();
  await expect(page.getByText(/No clips on this page/)).toBeVisible();
  await expect(page.locator("input[type=file]")).toBeHidden();
  await expect(workspace.getByText("Members", { exact: true })).toHaveCount(0);
  await workspace.getByText("Sign out").click();
  await signIn("owner");
  await workspace.getByText("Members", { exact: true }).click();
  await workspace.getByText("Revoke", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(workspace.getByText(/· Revoked/)).toBeVisible();
});
