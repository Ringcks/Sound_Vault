import type { Library } from "@/features/library/model";
export function exportLibraryMetadata({ assets, projects }: Pick<Library, "assets" | "projects">) {
  const backup = {
    app: "SoundVault",
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    projects,
    assets: assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      fileName: asset.fileName,
      category: asset.category,
      project: asset.project,
      tags: asset.tags,
      notes: asset.notes,
      createdAt: asset.createdAt,
      updatedAt: asset.updatedAt,
      hasAudio: asset.hasAudio,
      audioSizeBytes: asset.fileData?.size ?? null,
    })),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `soundvault-metadata-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(downloadUrl);
}
