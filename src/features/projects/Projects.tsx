import { Icon } from "@/components/Icon";
import type { AudioAsset } from "@/features/library/model";
import type { Playback } from "@/features/settings/usePreferences";
import { AudioPreview, Deck, localTracks } from "@/components/AudioPreview";
import type { ProjectActions } from "@/features/projects/useProjects";
import { apiEnabled } from "./projectApi";
import { ServerProjects } from "./ServerProjects";

type ProjectProps = {
  assets: AudioAsset[];
  actions: ProjectActions;
  selectedProject: string | null;
  setSelectedProject: (name: string | null) => void;
  playback: Playback;
};
export function Projects({ assets, actions, selectedProject, setSelectedProject, playback }: ProjectProps) {
  const { projects, newProjectName, setNewProjectName, createProject, renameProject, deleteProject } =
    actions;
  if (selectedProject)
    return (
      <ProjectDetails
        assets={assets.filter((a) => a.project === selectedProject)}
        selectedProject={selectedProject}
        playback={playback}
        back={() => setSelectedProject(null)}
        remove={actions.removeAsset}
      />
    );
  const groups = new Map<string, { count: number; categories: Set<string> }>();
  for (const asset of assets) {
    const group = groups.get(asset.project) ?? { count: 0, categories: new Set<string>() };
    group.count++;
    group.categories.add(asset.category);
    groups.set(asset.project, group);
  }
  return (
    <div>
      <header className="titlebar">
        <div>
          <small>Organization</small>
          <h2>Game Projects</h2>
        </div>
      </header>
      <div className="projectHeading">
        <div>
          <h3>Browser projects</h3>
          <p>
            {projects.length} saved project{projects.length === 1 ? "" : "s"}
          </p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            createProject();
          }}
        >
          <input
            type="text"
            value={newProjectName}
            onChange={(event) => setNewProjectName(event.target.value)}
            placeholder="Enter project name..."
            aria-label="Browser project name"
            className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            + Create Project
          </button>
        </form>
      </div>
      <div className="projectList">
        {[...projects]
          .sort((a, b) => a.localeCompare(b))
          .map((project) => {
            const group = groups.get(project);
            const assetCount = group?.count ?? 0;
            return (
              <div key={project} className="projectRow surface">
                <Icon name="projects" size={20} />
                <h4>{project}</h4>
                <p className="text-slate-500">
                  {assetCount} audio asset{assetCount !== 1 ? "s" : ""}
                </p>

                <div className="projectTags">
                  {group
                    ? [...group.categories].sort().map((category) => <span key={category}>{category}</span>)
                    : "No categories yet"}
                </div>
                <div className="projectActions">
                  <button onClick={() => setSelectedProject(project)} className="openProject">
                    View Assets
                  </button>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        const newName = prompt(`Rename "${project}" to:`, project);
                        if (newName !== null) {
                          renameProject(project, newName);
                        }
                      }}
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"
                    >
                      Rename
                    </button>
                    <button
                      onClick={() => deleteProject(project)}
                      className="flex-1 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
      </div>
      {projects.length === 0 && (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-lg font-semibold">No projects yet</p>
          <p className="mt-2 text-sm text-slate-500">Create your first game project to get started.</p>
        </div>
      )}
      {apiEnabled && <ServerProjects />}
    </div>
  );
}
function ProjectDetails({
  assets,
  selectedProject,
  playback,
  back,
  remove,
}: {
  assets: AudioAsset[];
  selectedProject: string;
  playback: Playback;
  back: () => void;
  remove: ProjectActions["removeAsset"];
}) {
  return (
    <div>
      <button
        onClick={back}
        className="mb-6 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50"
      >
        ← Back to Projects
      </button>

      <header className="mb-8">
        <p className="text-sm text-slate-500">SoundVault / Game Projects / {selectedProject}</p>

        <h2 className="mt-1 text-3xl font-bold tracking-tight">{selectedProject}</h2>
        <p className="mt-2 text-slate-500">Audio assets assigned to this project.</p>
      </header>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="mb-4 text-lg font-bold">Project Audio Assets</h3>
        {assets.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No audio assets assigned to this project yet.
          </p>
        ) : (
          <Deck tracks={localTracks(assets)} playback={playback}>
            <div className="space-y-3">
              {assets.map((asset) => (
                <div key={asset.id} className="rounded-xl border border-slate-100 p-4">
                  <div className="mb-3">
                    <p className="truncate font-medium">{asset.name}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">
                        {asset.fileName.split(".").pop()?.toUpperCase() || "AUDIO"}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
                        {asset.category}
                      </span>
                      {asset.fileData && (
                        <span className="text-xs text-slate-400">
                          {(asset.fileData.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      )}
                    </div>
                  </div>

                  {asset.previewUrl ? (
                    <AudioPreview name={asset.name} src={asset.previewUrl} />
                  ) : (
                    <p className="text-xs text-slate-400">Audio preview unavailable</p>
                  )}

                  <div className="mt-3 flex justify-end">
                    <button
                      onClick={() => remove(asset.id, selectedProject, asset.name)}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Remove from Project
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Deck>
        )}
      </div>
    </div>
  );
}
