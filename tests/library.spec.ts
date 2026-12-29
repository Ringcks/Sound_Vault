import { expect, test, type Page } from "@playwright/test";

async function library(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open Audio Library" }).click();
  await expect(page.getByText(/Saved in this browser|Library loaded from this browser/)).toBeVisible();
}

function silentClip(name = "test-clip.wav") {
  // 100 ms of mono PCM silence, 8 kHz.
  const buffer = Buffer.alloc(844, 128);
  Buffer.from(
    "524946464403000057415645666d74201000000001000100401f0000401f0000010008006461746120030000",
    "hex",
  ).copy(buffer);
  return { name, mimeType: "audio/wav", buffer };
}

async function importClip(page: Page) {
  await page.locator("input[type=file]").setInputFiles(silentClip());
  await expect(page.locator("tbody").getByText("test clip", { exact: true })).toBeVisible();
  await expect(page.getByText(/Saved in this browser/)).toBeVisible();
}

test("import, preview, search and reload", async ({ page }) => {
  await library(page);
  await expect(page.locator("tbody tr")).toHaveCount(3);
  await importClip(page);
  await library(page);
  await page.getByRole("searchbox").fill("test clip");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("audio")).toHaveJSProperty("duration", 0.1);
});

test("deleting all assets stays empty after reload", async ({ page }) => {
  await library(page);
  await page.getByLabel("Select all filtered audio assets").check();
  await page.getByText("Delete Selected", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/Showing 0 of 0/)).toBeVisible();
  await library(page);
  await expect(page.getByText(/Showing 0 of 0/)).toBeVisible();
});

test("a failed read never replaces a saved clip with demos", async ({ page }) => {
  await library(page);
  await importClip(page);
  await page.addInitScript(() => {
    if (sessionStorage.failedOnce) return;
    sessionStorage.failedOnce = "true";
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, version) {
      IDBFactory.prototype.open = open;
      if (name === "soundvault-library") throw new Error("Simulated read failure");
      return open.call(this, name, version);
    };
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Open Audio Library" })).toHaveCount(0);
  await page.getByText("Retry loading").click();
  await page.getByText("Open Audio Library").click();
  await expect(page.locator("audio")).toHaveCount(1);
});

test("single deletion clears selection and only deletes its own record", async ({ page }) => {
  await library(page);
  await importClip(page);
  await page.evaluate(() => {
    const proto = IDBObjectStore.prototype;
    const remove = proto.delete;
    proto.clear = proto.put = () => {
      throw Error("Unexpected rewrite");
    };
    proto.delete = function (key) {
      sessionStorage.deleted = String(key);
      return remove.call(this, key);
    };
  });
  await page.getByLabel("Select Old Wooden Door Creak").check();
  await page.locator("tr").filter({ hasText: "Old Wooden" }).getByText("Delete").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText("Delete Selected")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.deleted)).toBe("1");
  await library(page);
  await expect(page.locator("audio")).toHaveJSProperty("duration", 0.1);
  await expect(page.locator("tbody tr")).toHaveCount(3);
});

test("project assignment, rename and removal preserve audio", async ({ page }) => {
  await library(page);
  await importClip(page);
  await page.getByLabel("Select test clip").check();
  await page.getByText("Project tools").click();
  await page.getByPlaceholder("New project name").fill("Haunted");
  await page.getByText("Assign New Project").click();
  await expect(
    page.getByLabel("Assign project to selected assets").locator("option[value=Haunted]"),
  ).toHaveCount(1);
  await library(page);
  await page.getByRole("button", { name: /Game Projects/ }).click();
  const card = (name: string) => page.getByRole("heading", { name, exact: true }).locator("..");
  await expect(card("Haunted")).toContainText("1 audio asset");
  page.once("dialog", (d) => d.accept("Ghost"));
  await card("Haunted").getByText("Rename").click();
  await expect(card("Ghost")).toContainText("1 audio asset");
  await card("Ghost").getByText("Delete").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(card("Ghost")).toHaveCount(0);
  await library(page);
  await expect(page.locator("tr").filter({ hasText: "test clip" })).toContainText("Unassigned");
  await expect(page.locator("audio")).toHaveJSProperty("duration", 0.1);
});

test("a failed bulk edit rolls back earlier writes and can be retried", async ({ page }) => {
  await library(page);
  await page.evaluate(() => {
    const proto = IDBObjectStore.prototype;
    const put = proto.put;
    let writes = 0;
    proto.put = function (value) {
      if (++writes === 2) {
        proto.put = put;
        throw new DOMException("Storage full", "QuotaExceededError");
      }
      return put.call(this, value);
    };
  });
  await page.getByLabel("Select all filtered audio assets").check();
  await page.getByLabel("Change category of selected assets").selectOption("Voice");
  await expect(page.getByRole("alert").filter({ hasText: "Storage full" })).toBeVisible();
  const check = await page.context().newPage();
  await library(check);
  await expect(check.locator("tbody").getByText("Voice")).toHaveCount(0);
  await page.getByText("Retry save").click();
  await expect(page.locator("tbody").getByText("Voice")).toHaveCount(3);
  await library(page);
  await expect(page.locator("tbody").getByText("Voice")).toHaveCount(3);
});

test("stale tab cannot overwrite a newer change", async ({ page, context }) => {
  await library(page);
  const other = await context.newPage();
  await library(other);
  await page.getByLabel("Select Old Wooden Door Creak").check();
  await page.getByLabel("Change category of selected assets").selectOption("Voice");
  await expect(page.getByText(/Saved in this browser/)).toBeVisible();
  await other.getByLabel("Select Old Wooden Door Creak").check();
  await other.getByLabel("Change category of selected assets").selectOption("Impact");
  await expect(other.getByRole("alert").filter({ hasText: "Another tab" })).toBeVisible();
  await library(other);
  await expect(other.locator("tbody").getByText("Voice")).toHaveCount(1);
});

test("invalid project JSON is preserved and assigned names are recovered", async ({ page }) => {
  await library(page);
  await page.evaluate(() => localStorage.setItem("soundvault-projects", "{broken"));
  await library(page);
  await expect(page.getByRole("alert").filter({ hasText: "unreadable" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("soundvault-projects"))).toBe("{broken");
  await importClip(page);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).some(
        (key) => key.startsWith("soundvault-projects-backup-") && localStorage.getItem(key) === "{broken",
      ),
    ),
  ).toBe(true);
  await library(page);
  await page.getByLabel("Select test clip").check();
  await expect(page.getByLabel("Assign project to selected assets")).toContainText("Horror Prototype");
});

test("legacy v1 records load without writes and bulk updates touch only selected rows", async ({
  page,
}) => {
  await page.goto("/icon.svg");
  await page.evaluate(async () => {
    localStorage.setItem("soundvault-initialized", "true");
    localStorage.setItem("soundvault-projects", '["Empty project"]');
    localStorage.setItem("soundvault-theme", "dark");
    localStorage.setItem("soundvault-playback-preferences", '{"volume":0.3,"rate":1.5,"loop":true}');
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("soundvault-library", 1);
      request.onupgradeneeded = () => {
        const table = request.result.createObjectStore("audio-assets", { keyPath: "id" });
        for (const id of [1710000000000, 1710000000001]) {
          table.add({
            id,
            name: "Clip " + id,
            fileName: "legacy.wav",
            project: "Legacy",
            tags: [],
            notes: "",
            category: "UI",
            hasAudio: true,
            fileData: new Blob(["original"]),
            updatedAt: 1,
          });
        }
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
  });
  await page.addInitScript(() => {
    const proto = IDBObjectStore.prototype;
    const put = proto.put;
    proto.put = function (record) {
      sessionStorage.writes = (sessionStorage.writes || "") + record.id + ",";
      return put.call(this, record);
    };
    proto.clear = () => {
      throw Error("Unexpected clear");
    };
  });
  await library(page);
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("html")).toHaveAttribute("data-soundvault-theme", "dark");
  await expect(page.locator("audio").first()).toHaveJSProperty("volume", 0.3);
  await page.getByLabel("Select Clip 1710000000000").check();
  await expect(page.getByLabel("Assign project to selected assets")).toContainText("Empty project");
  await page.getByLabel("Change category of selected assets").selectOption("Impact");
  await expect(page.getByText(/Saved in this browser/)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.writes)).toBe("1710000000000,");
  const records = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("soundvault-library");
      request.onsuccess = () => resolve(request.result);
    });
    const request = db.transaction("audio-assets").objectStore("audio-assets").getAll();
    await new Promise<void>((resolve) => {
      request.onsuccess = () => resolve();
    });
    db.close();
    return Promise.all(
      request.result.map(async (item) => ({
        text: await item.fileData.text(),
        updated: item.updatedAt > 1,
        preview: "previewUrl" in item,
      })),
    );
  });
  expect(records).toEqual([
    { text: "original", updated: true, preview: false },
    { text: "original", updated: false, preview: false },
  ]);
});

test("blocked local storage prevents initialization and leaves saved audio intact", async ({ page }) => {
  await library(page);
  await importClip(page);
  await page.addInitScript(() => {
    if (sessionStorage.blockedOnce) return;
    sessionStorage.blockedOnce = "true";
    Object.defineProperty(window, "localStorage", {
      get() {
        throw Error("Denied");
      },
    });
  });
  await page.reload();
  await expect(page.getByText("Retry loading")).toBeVisible();
  await expect(page.locator("input[type=file]")).toHaveCount(0);
  await library(page);
  await expect(page.locator("audio")).toHaveJSProperty("duration", 0.1);
});

test("loading blocks imports until the existing library is available", async ({ page, context }) => {
  await library(page);
  await importClip(page);
  const loading = await context.newPage();
  await page.evaluate(() => {
    void navigator.locks.request(
      "soundvault-library",
      () =>
        new Promise<void>((resolve) =>
          window.addEventListener("release-library", () => resolve(), { once: true }),
        ),
    );
  });
  await loading.goto("/");
  await expect(loading.getByText("Loading SoundVault...")).toBeVisible();
  await expect(loading.locator("input[type=file]")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("release-library")));
  await loading.getByText("Open Audio Library").click();
  await expect(loading.locator("audio")).toHaveJSProperty("duration", 0.1);
});

test("filtered deletion warns about hidden assets and respects cancellation", async ({ page }) => {
  await library(page);
  await page.getByLabel("Select all filtered audio assets").check();
  await page.getByRole("searchbox").fill("door");
  await page.getByText("Delete Selected").click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("2 hidden");
  await modal.getByText("Cancel").click();
  await page.getByRole("searchbox").clear();
  await expect(page.locator("tbody input:checked")).toHaveCount(3);
  await library(page);
  await expect(page.locator("tbody tr")).toHaveCount(3);
});

test("a failed project change restores both the catalog and linked records", async ({ page }) => {
  await library(page);
  await importClip(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = function () {
      throw Error("Write failed");
    };
  });
  await page.getByLabel("Select test clip").check();
  await page.getByText("Project tools").click();
  await page.getByPlaceholder("New project name").fill("Pending");
  await page.getByText("Assign New Project").click();
  await expect(page.getByText(/Changes not saved. Write failed/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("soundvault-projects"))).not.toContain("Pending");
  await library(page);
  await expect(page.locator("tr").filter({ hasText: "test clip" })).toContainText("Unassigned");
});

test("drafts, filters and selections survive tab changes and edited metadata persists", async ({
  page,
}) => {
  await library(page);
  const filter = page.getByLabel("Filter by audio category");
  await filter.selectOption("Foley");
  await page.getByRole("searchbox").fill("door");
  await page.getByLabel("Select Old Wooden Door Creak").check();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const name = page.getByPlaceholder("e.g. Old Wooden Door Creak");
  await name.fill("Dungeon door");
  await page.getByPlaceholder("wood, creak, interior").fill("castle, metal");
  await page.getByPlaceholder("e.g. Horror Prototype").fill("Dungeon");
  await page.locator("nav").getByText("Settings").click();
  await page.locator("nav").getByText("Audio Library").click();
  await expect(name).toHaveValue("Dungeon door");
  await expect(filter).toHaveValue("Foley");
  await expect(page.getByRole("searchbox")).toHaveValue("door");
  await page.getByText("Save Changes").click();
  await expect(page.getByLabel("Select Dungeon door")).toBeChecked();
  await library(page);
  await page.getByRole("searchbox").fill("CASTLE");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText("Dungeon door");
  await expect(page.getByRole("cell", { name: "Dungeon", exact: true })).toBeVisible();
});

test("bulk tag changes apply only to selected assets and persist", async ({ page }) => {
  await library(page);
  await page.getByLabel("Select Old Wooden Door Creak").check();
  await page.getByLabel("Select Low Ambient Drone").check();
  await page.getByPlaceholder("New tag").fill("temp-tag");
  await page.getByRole("button", { name: "Add Tag" }).click();
  await expect(page.locator("tbody").getByText("temp-tag")).toHaveCount(2);
  await library(page);
  await page.getByLabel("Select Low Ambient Drone").check();
  await page.getByLabel("Remove tag from selected assets").selectOption("temp-tag");
  await expect(page.locator("tbody").getByText("temp-tag")).toHaveCount(1);
  await library(page);
  await page.getByRole("searchbox").fill("temp-tag");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText("Old Wooden Door Creak");
});

test("playback preferences work in library and project views and reset", async ({ page }) => {
  await library(page);
  await importClip(page);
  await page.getByLabel("Select test clip").check();
  await page.getByLabel("Assign project to selected assets").selectOption("Horror Prototype");
  await expect(page.locator("tr").filter({ hasText: "test clip" })).toContainText("Horror Prototype");
  const nav = page.locator("nav");
  await nav.getByText("Settings").click();
  await page.getByRole("button", { name: /Dark/ }).click();
  await page.getByRole("button", { name: "Audio Playback" }).click();
  await page.getByLabel("Default volume").fill("0.4");
  await page.getByLabel("Default playback speed").selectOption("1.25");
  await page.getByLabel("Loop audio previews by default").check();
  await library(page);
  await expect(page.locator("html")).toHaveAttribute("data-soundvault-theme", "dark");
  const audio = page.locator("audio");
  await expect(audio).toHaveJSProperty("playbackRate", 1.25);
  await expect(audio).toHaveJSProperty("volume", 0.4);
  await expect(audio).toHaveJSProperty("loop", true);
  await nav.getByText("Game Projects").click();
  await page
    .getByRole("heading", { name: "Horror Prototype" })
    .locator("..")
    .getByText("View Assets")
    .click();
  await expect(audio).toHaveJSProperty("playbackRate", 1.25);
  await expect(audio).toHaveJSProperty("loop", true);
  await nav.getByText("Settings").click();
  await page.getByRole("button", { name: "Audio Playback" }).click();
  await page.getByText("Reset playback defaults").click();
  await nav.getByText("Audio Library").click();
  await expect(audio).toHaveJSProperty("volume", 0.8);
  await expect(audio).toHaveJSProperty("playbackRate", 1);
  await expect(audio).toHaveJSProperty("loop", false);
});

test("metadata export preserves file details without audio or preview URLs", async ({ page }) => {
  await library(page);
  await importClip(page);
  await page.locator("nav").getByText("Settings").click();
  await page.getByRole("button", { name: "Backup & Data" }).click();
  const download = page.waitForEvent("download");
  await page.getByText("Export metadata", { exact: true }).click();
  const stream = await (await download).createReadStream();
  let content = "";
  for await (const chunk of stream) content += chunk.toString();
  const metadata = JSON.parse(content);
  expect(metadata.formatVersion).toBe(1);
  expect(metadata.assets).toHaveLength(4);
  expect(metadata.assets).toContainEqual(
    expect.objectContaining({ fileName: "test-clip.wav", audioSizeBytes: 844 }),
  );
  expect(content).not.toMatch(/fileData|previewUrl/);
});

test("mixed import reports rejected files and keeps valid clips playable", async ({ page }) => {
  await library(page);
  await page
    .locator("input[type=file]")
    .setInputFiles([
      silentClip(),
      { name: "blank.wav", mimeType: "audio/wav", buffer: Buffer.alloc(0) },
      { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("text") },
    ]);
  await expect(page.getByText(/Skipped 2 files/)).toBeVisible();
  await expect(page.locator("audio")).toHaveCount(1);
  await library(page);
  await expect(page.locator("tbody tr")).toHaveCount(4);
  const audio = page.locator("audio");
  await audio.evaluate(async (element: HTMLAudioElement) => {
    element.muted = true;
    element.loop = true;
    await element.play();
  });
  await expect(page.getByText("Playing preview")).toBeVisible();
  await audio.evaluate((element: HTMLAudioElement) => element.pause());
  await expect(page.getByText("Ready to preview")).toBeVisible();
});

test("unplayable audio reports a decode error without removing the record", async ({ page }) => {
  await library(page);
  await page.locator("input[type=file]").setInputFiles({
    name: "broken.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from("broken media"),
  });
  await expect(page.getByText(/Unable to play/)).toBeVisible();
  await library(page);
  await expect(page.getByText("broken.wav")).toBeVisible();
  await expect(page.getByText(/Unable to play/)).toBeVisible();
});

test("invalid project names and blank edits leave persisted data unchanged", async ({ page }) => {
  await library(page);
  const messages: string[] = [];
  page.on("dialog", async (dialog) => {
    messages.push(dialog.message());
    await dialog.accept();
  });
  await page.locator("tr").filter({ hasText: "Old Wooden" }).getByText("Edit").click();
  await page.getByPlaceholder("e.g. Old Wooden Door Creak").fill("   ");
  await page.getByText("Save Changes").click();
  await page.getByText("Cancel", { exact: true }).click();
  await page.locator("nav").getByText("Game Projects").click();
  for (const name of ["  ", " Horror Prototype ", "Unassigned"]) {
    await page.getByPlaceholder("Enter project name...").fill(name);
    await page.getByText("+ Create Project", { exact: true }).click();
  }
  expect(messages).toEqual([
    "Please enter an asset name.",
    "Please enter a project name.",
    "This project already exists.",
    "This project already exists.",
  ]);
  await library(page);
  await expect(page.getByLabel("Select Old Wooden Door Creak")).toBeVisible();
  await page.locator("nav").getByText("Game Projects").click();
  await expect(page.getByText("2 saved projects")).toBeVisible();
});

test("filtered bulk deletion preserves the other categories after reload", async ({ page }) => {
  await library(page);
  await page.getByLabel("Select Old Wooden Door Creak").check();
  await page.getByLabel("Change category of selected assets").selectOption("Footsteps");
  await expect(page.getByText(/Saved in this browser/)).toBeVisible();
  await page.getByText("Clear Selection").click();
  await page.getByLabel("Filter by audio category").selectOption("Footsteps");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.getByLabel("Select all filtered audio assets").check();
  await page.getByText("Delete Selected", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText(/Showing 0 of 1/)).toBeVisible();
  await library(page);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.getByLabel("Select Low Ambient Drone")).toBeVisible();
});
