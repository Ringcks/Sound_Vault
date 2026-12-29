import { confirmAction } from "@/components/confirmAction";
import type { UpdateLibrary } from "./useLibrary";

import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import type { AudioAsset, AssetFormValues } from "./model";
import { filterAssets, importAudio, editDetails } from "./assetUtils";
export function useAssets(assets: AudioAsset[], updateLibrary: UpdateLibrary) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [newTagName, setNewTagName] = useState("");
  const [skippedFiles, setSkippedFiles] = useState(0);

  const [draft, setDraft] = useState<(AssetFormValues & { id: number }) | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const filteredAssets = useMemo(
    () => filterAssets(assets, search, categoryFilter),
    [assets, search, categoryFilter],
  );
  const allFilteredSelected =
    filteredAssets.length > 0 && filteredAssets.every((asset) => selected.has(asset.id));
  function toggleAssetSelection(id: number) {
    setSelected((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  function toggleSelectAllFiltered() {
    const next = new Set(selected);
    for (const { id } of filteredAssets) {
      if (allFilteredSelected) next.delete(id);
      else next.add(id);
    }
    setSelected(next);
  }
  function importFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    const imported = importAudio(files, assets);
    event.target.value = "";
    setSkippedFiles(files.length - imported.length);
    if (imported.length) updateLibrary((current) => [...imported, ...current]);
  }
  function startEditing(asset: AudioAsset) {
    setDraft({
      id: asset.id,
      name: asset.name,
      category: asset.category,
      project: asset.project,
      tags: asset.tags.join(", "),
      notes: asset.notes,
    });
  }
  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!draft) return;
    if (!draft.name.trim()) {
      alert("Please enter an asset name.");
      return;
    }

    updateLibrary((current) =>
      current.map((asset) => (asset.id === draft.id ? editDetails(asset, draft) : asset)),
    );
    setDraft(null);
  }
  function remove(ids: Set<number>) {
    updateLibrary((current) => current.filter((asset) => !ids.has(asset.id)));
    if (draft && ids.has(draft.id)) setDraft(null);
    setSelected(new Set([...selected].filter((id) => !ids.has(id))));
  }
  async function deleteAsset(id: number) {
    const asset = assets.find((item) => item.id === id);
    if (
      !(await confirmAction(
        `Remove "${asset?.name ?? "this audio asset"}" from SoundVault? The original audio file on your computer will not be deleted.`,
      ))
    )
      return;

    remove(new Set([id]));
  }
  async function bulkDeleteAssets() {
    const hidden = selected.size - filteredAssets.filter((asset) => selected.has(asset.id)).length;
    const confirmed = await confirmAction(
      `Delete ${selected.size} selected audio asset(s) (${hidden} hidden by filters)? The original audio files on your computer will not be deleted.`,
    );

    if (confirmed) remove(selected);
  }
  function changeSelected(change: (asset: AudioAsset) => AudioAsset) {
    updateLibrary((current) => current.map((asset) => (selected.has(asset.id) ? change(asset) : asset)));
  }
  function bulkChangeCategory(category: string) {
    changeSelected((asset) => ({ ...asset, category }));
  }
  function bulkAssignProject(project: string) {
    changeSelected((asset) => ({ ...asset, project: project.trim() }));
  }
  function bulkAddTag() {
    const tag = newTagName.trim();
    if (!tag || selected.size === 0) {
      alert("Please enter a tag name.");
      return;
    }

    changeSelected((asset) => ({
      ...asset,
      tags: asset.tags.includes(tag) ? asset.tags : [...asset.tags, tag],
    }));
    setNewTagName("");
  }
  function bulkRemoveTag(tag: string) {
    changeSelected((asset) => ({ ...asset, tags: asset.tags.filter((existing) => existing !== tag) }));
  }
  return {
    assets,
    filteredAssets,
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    importFiles,
    skippedFiles,
    selection: {
      selected,
      toggleAssetSelection,
      allFilteredSelected,
      toggleSelectAllFiltered,
      clear: () => setSelected(new Set()),
    },
    editor: {
      draft,
      startEditing,
      saveEdit,
      deleteAsset,
      cancel: () => setDraft(null),
      change: (key: keyof AssetFormValues, value: string) =>
        setDraft((current) => current && { ...current, [key]: value }),
    },
    bulk: {
      newTagName,
      setNewTagName,
      bulkAddTag,
      bulkRemoveTag,
      bulkAssignProject,
      bulkChangeCategory,
      bulkDeleteAssets,
    },
  };
}
export type AssetBrowser = ReturnType<typeof useAssets>;
