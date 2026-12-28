import { useEffect, useRef, useState } from "react";
import type { AudioAsset, Library } from "@/features/library/model";

import { loadLibrary, releasePreviews, saveLibrary } from "./storage";
const initialAssets: AudioAsset[] = [
  {
    id: 1,
    name: "Old Wooden Door Creak",
    fileName: "No file imported yet",
    category: "Foley",
    project: "Horror Prototype",
    tags: ["door", "wood", "creak"],
    notes: "Long creak for an abandoned building.",
    hasAudio: false,
  },
  {
    id: 2,
    name: "Footsteps on Concrete",
    fileName: "No file imported yet",
    category: "Footsteps",
    project: "Horror Prototype",
    tags: ["footsteps", "concrete", "walking"],
    notes: "Check volume and loop consistency.",
    hasAudio: false,
  },
  {
    id: 3,
    name: "Low Ambient Drone",
    fileName: "No file imported yet",
    category: "Ambience",
    project: "Memento Shadows",
    tags: ["ambient", "dark", "tension"],
    notes: "Background layer for a quiet puzzle room.",
    hasAudio: false,
  },
];

export function useLibrary() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [failed, setFailed] = useState(false);
  const previews = useRef<AudioAsset[]>([]);

  function showLibrary(result: Library) {
    previews.current = result.assets;
    setLibrary(result);
  }

  useEffect(() => {
    let cancelled = false;
    loadLibrary(initialAssets)
      .then((result) => {
        if (cancelled) releasePreviews(result.assets);
        else showLibrary(result);
      })
      .catch((error) => {
        console.error("Library unavailable", error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      releasePreviews(previews.current);
    };
  }, []);

  return { library, failed, showLibrary };
}
export function useLibraryUpdates(library: Library, onSaved: (library: Library) => void) {
  const { assets, projects } = library;
  const [save, setSave] = useState<
    { status: "loaded" | "saving" | "saved" } | { status: "failed"; failure: string }
  >({ status: "loaded" });
  const { status } = save;
  const storageMessage = {
    loaded: "Library loaded from this browser",
    saving: "Saving changes...",
    saved: "Saved in this browser",
    failed: "Changes not saved",
  }[status];
  const pending = useRef<Library | null>(null);
  useEffect(() => {
    return () => {
      if (pending.current) releasePreviews(pending.current.assets);
    };
  }, []);
  async function persist(next: Library) {
    pending.current = next;
    setSave({ status: "saving" });
    try {
      const saved = await saveLibrary(library, next);
      const remaining = new Set(saved.assets.map((asset) => asset.id));
      releasePreviews(assets.filter((asset) => !remaining.has(asset.id)));
      pending.current = null;
      onSaved(saved);
      setSave({ status: "saved" });
    } catch (error) {
      console.error("Save failed", error);
      setSave({
        status: "failed",
        failure:
          error instanceof Error && error.name === "QuotaExceededError"
            ? "Storage full. Free space without clearing SoundVault site data, then retry."
            : error instanceof Error
              ? error.message
              : "Check browser storage.",
      });
    }
  }

  function updateLibrary(change: (current: AudioAsset[]) => AudioAsset[], names = projects) {
    if (pending.current) return;
    const previous = new Map(assets.map((asset) => [asset.id, asset]));
    const now = Date.now();
    const updated = change(assets).map((asset) => {
      const old = previous.get(asset.id);
      return old && old !== asset ? { ...asset, updatedAt: Math.max(now, (old.updatedAt ?? 0) + 1) } : asset;
    });
    void persist({ ...library, assets: updated, projects: names });
  }

  function retry() {
    if (pending.current) void persist(pending.current);
  }
  return { save, storageMessage, updateLibrary, retry };
}
export type UpdateLibrary = ReturnType<typeof useLibraryUpdates>["updateLibrary"];
