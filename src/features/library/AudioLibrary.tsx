import { Icon } from "@/components/Icon";
import type { AssetBrowser } from "./useAssets";
import { categories } from "./model";
import type { ProjectActions } from "@/features/projects/useProjects";
import type { Playback } from "@/features/settings/usePreferences";

import { useRef } from "react";
import { BulkActions } from "./BulkActions";
import { AssetTable } from "./AssetTable";
export function AudioLibrary({
  browser,
  playback,
  actions,
  storageMessage,
}: {
  browser: AssetBrowser;
  actions: ProjectActions;
  playback: Playback;
  storageMessage: string;
}) {
  const { search, setSearch, categoryFilter, setCategoryFilter, selection, importFiles } = browser;
  const fileInputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <header className="titlebar">
        <div>
          <small>Browser · This device</small>
          <h2>Audio Library</h2>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".wav,.mp3,audio/wav,audio/mpeg"
            multiple
            onChange={importFiles}
            className="hidden"
          />
          <button className="primary" onClick={() => fileInputRef.current?.click()}>
            <Icon name="upload" />
            Import Audio Files
          </button>
        </div>
      </header>
      <p className="storageLine">{storageMessage} · WAV &amp; MP3 · Keep your original files</p>
      {browser.skippedFiles > 0 && (
        <p role="alert" className="mb-4 text-sm font-medium">
          Skipped {browser.skippedFiles} {browser.skippedFiles === 1 ? "file" : "files"}. Choose non-empty
          WAV or MP3 files.
        </p>
      )}
      <section className="surface library">
        <div className="tools">
          <div className="assetSearch">
            <Icon name="search" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search assets, tags, projects and notes…"
              aria-label="Search audio assets"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filter by audio category"
          >
            <option value="All">All categories</option>
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
          {(search || categoryFilter !== "All") && (
            <button
              onClick={() => {
                setSearch("");
                setCategoryFilter("All");
              }}
            >
              Reset filters
            </button>
          )}
        </div>

        {selection.selected.size > 0 && (
          <BulkActions
            selected={selection.selected}
            clear={selection.clear}
            assets={browser.assets}
            bulk={browser.bulk}
            actions={actions}
          />
        )}
        <AssetTable browser={browser} playback={playback} />
      </section>
    </>
  );
}
