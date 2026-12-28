import type { Library } from "@/features/library/model";
import { playbackRates, type Preferences } from "./usePreferences";
import { exportLibraryMetadata } from "./exportMetadata";
export function Settings({
  library,
  preferences,
  storageMessage,
}: {
  library: Pick<Library, "assets" | "projects">;
  preferences: Preferences;
  storageMessage: string;
}) {
  const { assets, projects } = library;
  const { theme, setTheme, playback, setPlayback, resetPlaybackPreferences } = preferences;
  const { volume: playbackVolume, rate: playbackRate, loop: loopByDefault } = playback;
  return (
    <div>
      <header className="mb-8">
        <p className="text-sm text-slate-500">SoundVault / Settings</p>

        <h2 className="mt-1 text-3xl font-bold tracking-tight">Settings</h2>
        <p className="mt-2 text-slate-500">
          Manage your workspace appearance, audio defaults, and library data.
        </p>
      </header>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <h3 className="text-lg font-bold">Appearance</h3>
              <p className="mt-1 text-sm text-slate-500">Choose the theme used throughout SoundVault.</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              Saved automatically
            </span>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTheme("light")}
              aria-pressed={theme === "light"}
              className={`rounded-xl border p-4 text-left transition ${theme === "light" ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-100" : "border-slate-200 hover:border-slate-300"}`}
            >
              <div className="mb-3 flex h-16 items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="h-full w-5 rounded bg-slate-900" />
                <div className="flex-1 space-y-2">
                  <div className="h-2 w-2/3 rounded bg-slate-200" />
                  <div className="h-2 w-full rounded bg-slate-100" />
                  <div className="h-2 w-1/2 rounded bg-slate-100" />
                </div>
              </div>
              <span className="font-semibold">Light</span>
              <span className="mt-1 block text-xs text-slate-500">Bright workspace</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              aria-pressed={theme === "dark"}
              className={`rounded-xl border p-4 text-left transition ${theme === "dark" ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-100" : "border-slate-200 hover:border-slate-300"}`}
            >
              <div className="mb-3 flex h-16 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 p-3">
                <div className="h-full w-5 rounded bg-slate-600" />
                <div className="flex-1 space-y-2">
                  <div className="h-2 w-2/3 rounded bg-slate-600" />
                  <div className="h-2 w-full rounded bg-slate-700" />
                  <div className="h-2 w-1/2 rounded bg-slate-700" />
                </div>
              </div>
              <span className="font-semibold">Dark</span>
              <span className="mt-1 block text-xs text-slate-500">Low-light workspace</span>
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-bold">Audio Playback</h3>
          <p className="mt-1 text-sm text-slate-500">
            Set the defaults used by audio previews in your library.
          </p>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="default-volume" className="text-sm font-medium text-slate-700">
                  Default volume
                </label>
                <span className="text-sm font-semibold tabular-nums">
                  {Math.round(playbackVolume * 100)}%
                </span>
              </div>
              <input
                id="default-volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={playbackVolume}
                onChange={(event) => setPlayback({ ...playback, volume: Number(event.target.value) })}
                className="mt-3 w-full accent-indigo-600"
              />
              <p className="mt-1 text-xs text-slate-400">Starting volume for each preview.</p>
            </div>
            <div>
              <label htmlFor="playback-speed" className="text-sm font-medium text-slate-700">
                Default playback speed
              </label>
              <select
                id="playback-speed"
                value={playbackRate}
                onChange={(event) => setPlayback({ ...playback, rate: Number(event.target.value) })}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                {playbackRates.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-400">1× is the original playback speed.</p>
            </div>
          </div>
          <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4">
            <input
              type="checkbox"
              checked={loopByDefault}
              onChange={(event) => setPlayback({ ...playback, loop: event.target.checked })}
              className="mt-1 h-4 w-4 accent-indigo-600"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800">Loop audio previews by default</span>
              <span className="mt-1 block text-xs text-slate-500">
                Automatically repeat a preview when it reaches the end.
              </span>
            </span>
          </label>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={resetPlaybackPreferences}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Reset playback defaults
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-bold">Library & Storage</h3>
          <p className="mt-1 text-sm text-slate-500">A summary of the data stored by this browser.</p>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Audio assets</p>
              <p className="mt-2 text-2xl font-bold">{assets.length}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Imported files</p>
              <p className="mt-2 text-2xl font-bold">
                {assets.filter((asset) => asset.hasAudio && asset.fileData).length}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Game projects</p>
              <p className="mt-2 text-2xl font-bold">{projects.length}</p>
            </div>
          </div>

          <div className="mt-5 flex flex-col justify-between gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold">Storage status</p>
              <p className="mt-1 text-xs text-slate-500">
                {storageMessage}. Your library is stored locally in this browser.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Browser storage
            </span>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold">Export library metadata</p>
              <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">
                Download a JSON file containing asset details and project names. Audio files themselves are
                not included.
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportLibraryMetadata(library)}
              className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Export metadata
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-bold">About SoundVault</h3>
          <p className="mt-2 text-sm text-slate-500">
            A personal audio asset library for organizing and previewing game-development sound effects,
            ambience, music, and voice assets.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-400">Portfolio project</span>
            <span className="text-xs text-slate-400">Built with Next.js, React, and TypeScript</span>
          </div>
        </section>
      </div>
    </div>
  );
}
