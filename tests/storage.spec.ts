import { expect, test, type Page } from "@playwright/test";

async function settings(page: Page) {
  await page.goto("/");
  await page.locator("nav").getByText("Settings").click();
}

test("a theme change in another tab does not roll back playback defaults", async ({ page, context }) => {
  await settings(page);
  await page.getByRole("button", { name: "Audio Playback" }).click();
  const other = await context.newPage();
  await settings(other);
  await page.getByLabel("Default playback speed").selectOption("1.5");
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem("soundvault-playback-preferences") ?? "{}").rate),
    )
    .toBe(1.5);
  await other.getByRole("button", { name: /Dark/ }).click();
  await expect.poll(() => other.evaluate(() => localStorage.getItem("soundvault-theme"))).toBe("dark");
  await settings(page);
  await page.getByRole("button", { name: "Audio Playback" }).click();
  await expect(page.getByLabel("Default playback speed")).toHaveValue("1.5");
  await expect(page.locator("html")).toHaveAttribute("data-soundvault-theme", "dark");
});

test("preference write failure clears after a successful retry", async ({ page }) => {
  await settings(page);
  await page.getByRole("button", { name: "Audio Playback" }).click();
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "soundvault-playback-preferences") {
        Storage.prototype.setItem = set;
        throw new DOMException("Full", "QuotaExceededError");
      }
      set.call(this, key, value);
    };
  });
  await page.getByLabel("Default playback speed").selectOption("1.5");
  await expect(page.getByText("Preferences could not be saved.")).toBeVisible();
  await page.getByText("Retry preferences").click();
  await expect(page.getByText("Preferences could not be saved.")).toHaveCount(0);
  await settings(page);
  await page.getByRole("button", { name: "Audio Playback" }).click();
  await expect(page.getByLabel("Default playback speed")).toHaveValue("1.5");
});

test("malformed IndexedDB record blocks edits without rewriting valid rows", async ({ page }) => {
  await settings(page);
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("soundvault-library");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("audio-assets", "readwrite");
        tx.objectStore("audio-assets").add({ id: 404, name: "damaged", tags: null });
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        db.close();
      };
    });
  });
  await page.reload();
  await expect(page.getByText("Retry loading")).toBeVisible();
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  const rows = await page.evaluate(
    () =>
      new Promise<{ name: string }[]>((resolve, reject) => {
        const request = indexedDB.open("soundvault-library");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const read = db.transaction("audio-assets").objectStore("audio-assets").getAll();
          read.onsuccess = () => resolve(read.result);
          read.onerror = () => reject(read.error);
          db.close();
        };
      }),
  );
  expect(rows).toHaveLength(4);
  expect(rows[0].name).toBe("Old Wooden Door Creak");
  expect(rows[3]).toEqual({ id: 404, name: "damaged", tags: null });
});

test("invalid playback JSON falls back without replacing the original on load", async ({ page }) => {
  await settings(page);
  await page.evaluate(() => localStorage.setItem("soundvault-playback-preferences", "{bad"));
  await settings(page);
  await page.getByRole("button", { name: "Audio Playback" }).click();
  await expect(page.getByLabel("Default volume")).toHaveValue("0.8");
  await expect(page.getByLabel("Default playback speed")).toHaveValue("1");
  await expect(page.getByLabel("Loop audio previews by default")).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("soundvault-playback-preferences"))).toBe("{bad");
});
