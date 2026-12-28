import assert from "node:assert/strict";
import { test } from "node:test";
import { editDetails, filterAssets, importAudio } from "../../src/features/library/assetUtils.ts";

const door = {
  id: 101,
  name: "Door creak",
  category: "Foley",
  fileName: "hinge-03.wav",
  project: "Castle",
  tags: ["wood", "interior"],
  notes: "Loop at midnight",
  hasAudio: false,
};
const steps = { ...door, id: 102, name: "Footsteps", category: "Footsteps" };

test("search combines category with case-insensitive queries across metadata", () => {
  for (const query of [" Door ", "03.WAV", "foley", "castle", "Interior", "MIDNIGHT"]) {
    assert.deepEqual(filterAssets([door, steps], query, "Foley"), [door], query);
  }
  assert.deepEqual(filterAssets([steps, door], "   ", "All"), [steps, door]);
  assert.deepEqual(filterAssets([steps, door], "door", "Footsteps"), []);
});

test("editing normalizes fields and duplicate tags without mutating the original audio", () => {
  const original = Object.freeze({ ...door, fileData: new Blob(["test"]), hasAudio: true });
  const edited = editDetails(original, {
    name: "  Gate  ",
    category: "Impact",
    project: " ",
    tags: " wood, ,wood, metal ",
    notes: "  short ",
  });
  assert.deepEqual(edited, {
    ...original,
    name: "Gate",
    category: "Impact",
    project: "Unassigned",
    tags: ["wood", "metal"],
    notes: "short",
  });
  assert.equal(edited.fileData, original.fileData);
  assert.equal(original.project, "Castle");
});

test("batch import avoids existing numeric IDs even with an identical clock and filename", (t) => {
  t.mock.method(Date, "now", () => door.id);
  const file = new File(["test"], "stone_step-01.WAV");
  const imported = importAudio([file, file], [door, steps]);
  t.after(() => imported.forEach((asset) => URL.revokeObjectURL(asset.previewUrl)));
  assert.deepEqual(
    imported.map((asset) => asset.id),
    [103, 104],
  );
  assert.equal(imported[0].name, "stone step 01");
  assert.equal(imported[0].fileData, file);
  assert.notEqual(imported[0].previewUrl, imported[1].previewUrl);
});

test("empty and unsupported files are skipped without dropping a valid selection", (t) => {
  const valid = new File(["test"], "effect.MP3");
  const imported = importAudio([new File([], "empty.wav"), new File(["text"], "notes.txt"), valid], []);
  t.after(() => imported.forEach((asset) => URL.revokeObjectURL(asset.previewUrl)));
  assert.deepEqual(
    imported.map((asset) => asset.fileName),
    [valid.name],
  );
});
