import type { AudioAsset, AssetFormValues } from "./model";
export function filterAssets(assets: AudioAsset[], search: string, category: string) {
  const query = search.trim().toLowerCase();
  return assets.filter((asset) => {
    if (category !== "All" && asset.category !== category) return false;
    return (
      !query ||
      [asset.name, asset.fileName, asset.category, asset.project, asset.notes, ...asset.tags].some((value) =>
        value.toLowerCase().includes(query),
      )
    );
  });
}
export function importAudio(files: File[], assets: AudioAsset[]): AudioAsset[] {
  const selectedFiles = files.filter(
    (file) =>
      file.size > 0 &&
      (/\.(wav|mp3)$/i.test(file.name) ||
        ["audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp3"].includes(file.type)),
  );
  // Keep legacy numeric IDs and allocate unique values within this batch.
  const used = new Set(assets.map((asset) => asset.id));
  let id = Date.now();
  return selectedFiles.map((file) => {
    while (used.has(id)) id++;
    used.add(id);
    const name = file.name
      .replace(/\.(wav|mp3)$/i, "")
      .replace(/[.\_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const now = Date.now();
    return {
      id,
      name: name || file.name,
      fileName: file.name,
      category: "Other",
      project: "Unassigned",
      tags: [],
      notes: "",
      createdAt: now,
      updatedAt: now,
      previewUrl: URL.createObjectURL(file),
      fileData: file,
      hasAudio: true,
    };
  });
}
export function editDetails(asset: AudioAsset, editAsset: AssetFormValues): AudioAsset {
  return {
    ...asset,
    name: editAsset.name.trim(),
    category: editAsset.category,
    project: editAsset.project.trim() || "Unassigned",
    tags: [
      ...new Set(
        editAsset.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ],
    notes: editAsset.notes.trim(),
  };
}
