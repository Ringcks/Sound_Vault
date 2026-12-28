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
      <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-slate-500">SoundVault / Overview</p>
          <h2 className="mt-1 text-3xl font-bold tracking-tight">Game Audio Library</h2>
          <p className="mt-2 text-slate-500">
            Import WAV and MP3 files, preview sounds, and organize them across projects.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">
            DT
          </div>
          <div>
            <p className="text-sm font-semibold">My Workspace</p>
            <p className="text-xs text-slate-500">Local demo library</p>
          </div>
        </div>
      </header>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-semibold text-indigo-950">Add sounds without typing file paths</h3>
          <p className="mt-1 text-sm leading-6 text-indigo-900">
            Select one or more WAV or MP3 files from your computer. SoundVault fills in each filename
            automatically.
          </p>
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
          <button
            onClick={() => fileInputRef.current?.click()}
            className="whitespace-nowrap rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            + Import Audio Files
          </button>
        </div>
      </div>

      {browser.skippedFiles > 0 && (
        <p role="alert" className="mb-4 text-sm font-medium">
          Skipped {browser.skippedFiles} {browser.skippedFiles === 1 ? "file" : "files"}. Choose non-empty WAV
          or MP3 files.
        </p>
      )}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 xl:flex-row xl:items-center">
          <div>
            <h3 className="text-lg font-bold">Audio Assets</h3>
            <p className="mt-1 text-sm text-slate-500">
              Search filenames, projects, categories, tags, and notes.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search audio assets..."
              aria-label="Search audio assets"
              className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:w-56"
            />
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter by audio category"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
            >
              <option>All</option>
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </div>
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
      <p className="mt-6 text-center text-xs text-slate-400">
        SoundVault · Imported files stay in this browser · Built with Next.js and TypeScript
      </p>
      <p className="mt-2 text-center text-xs text-slate-400">
        {storageMessage}. Audio and metadata are stored locally in this browser. Keep backups of important
        source files.
      </p>
    </>
  );
}
