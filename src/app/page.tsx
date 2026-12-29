"use client";
import { useState } from "react";
import type { Library } from "@/features/library/model";
import { useLibrary, useLibraryUpdates } from "@/features/library/useLibrary";
import { useAssets } from "@/features/library/useAssets";
import { AudioLibrary } from "@/features/library/AudioLibrary";
import { Sidebar, type Tab } from "@/components/Sidebar";
import { Settings } from "@/features/settings/Settings";
import { usePreferences } from "@/features/settings/usePreferences";
import { Overview } from "@/features/dashboard/Overview";
import { Projects } from "@/features/projects/Projects";
import { useProjects } from "@/features/projects/useProjects";
import { ServerLibrary } from "@/features/server/ServerLibrary";

export default function Home() {
  const { library, failed, showLibrary } = useLibrary();
  if (failed)
    return (
      <main className="p-8">
        <p role="alert">
          Could not load your library. Editing is disabled to protect saved
          data. Use HTTPS or localhost, check browser storage permissions and
          close older SoundVault tabs.
        </p>
        <button
          className="mt-4 rounded bg-indigo-600 p-3 text-white"
          onClick={() => location.reload()}
        >
          Retry loading
        </button>
      </main>
    );
  if (!library)
    return (
      <main role="status" className="p-8">
        Loading SoundVault...
      </main>
    );
  return <Workspace library={library} onSaved={showLibrary} />;
}
function Workspace({
  library,
  onSaved,
}: {
  library: Library;
  onSaved: (saved: Library) => void;
}) {
  const { assets, projects } = library;

  const { save, storageMessage, updateLibrary, retry } = useLibraryUpdates(
    library,
    onSaved,
  );
  const preferences = usePreferences(library.theme);
  const { preferenceError, playback } = preferences;
  // Keep draft edits, filters and selection alive while navigating between tabs.
  const browser = useAssets(assets, updateLibrary);
  const actions = useProjects(projects, updateLibrary);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  return (
    <>
      {library.invalidProjects && (
        <p role="alert">
          Saved project list unreadable. Showing linked projects only. The
          original list will be backed up before saving.
        </p>
      )}
      {preferenceError && (
        <div role="alert" className="bg-red-50 p-4 text-red-950">
          <p>Preferences could not be saved.</p>
          <button className="underline" onClick={preferences.retryPreferences}>
            Retry preferences
          </button>
        </div>
      )}
      {save.status === "failed" && (
        <div role="alert" className="bg-red-50 p-4 text-red-950">
          <p>Changes not saved. {save.failure}</p>
          <button className="mr-6 underline" onClick={retry}>
            Retry save
          </button>
          <button className="underline" onClick={() => location.reload()}>
            Discard unsaved change and reload
          </button>
        </div>
      )}
      <main
        inert={save.status === "saving" || save.status === "failed"}
        className="min-h-screen bg-slate-50 text-slate-900 md:flex"
      >
        <Sidebar
          activeTab={activeTab}
          navigate={(tab) => {
            setActiveTab(tab);
            setSelectedProject(null);
          }}
        />
        <section className="min-w-0 flex-1 p-5 sm:p-8">
          {activeTab === "server" && <ServerLibrary playback={playback} />}
          {activeTab === "library" && (
            <p className="mb-2 text-sm font-semibold">
              Browser storage · This device only
            </p>
          )}
          {activeTab === "overview" && (
            <Overview
              assets={assets}
              openLibrary={() => setActiveTab("library")}
            />
          )}
          {activeTab === "library" && (
            <AudioLibrary
              browser={browser}
              playback={playback}
              actions={actions}
              storageMessage={storageMessage}
            />
          )}
          {activeTab === "projects" && (
            <Projects
              assets={assets}
              playback={playback}
              actions={actions}
              selectedProject={selectedProject}
              setSelectedProject={setSelectedProject}
            />
          )}
          {activeTab === "settings" && (
            <Settings
              library={library}
              preferences={preferences}
              storageMessage={storageMessage}
            />
          )}
        </section>
      </main>
    </>
  );
}
