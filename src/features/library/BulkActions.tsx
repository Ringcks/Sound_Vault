import type { AssetBrowser } from "./useAssets";
import { categories } from "./model";
import type { ProjectActions } from "@/features/projects/useProjects";

export function BulkActions({
  selected,
  clear,
  assets,
  bulk,
  actions,
}: {
  selected: ReadonlySet<number>;
  clear: () => void;
  assets: AssetBrowser["assets"];
  bulk: AssetBrowser["bulk"];
  actions: ProjectActions;
}) {
  const {
    newTagName,
    setNewTagName,
    bulkAddTag,
    bulkRemoveTag,
    bulkAssignProject,
    bulkChangeCategory,
    bulkDeleteAssets,
  } = bulk;
  const { projects, newProjectName, setNewProjectName, createProject, renameProject, deleteProject } =
    actions;

  const selectedTags = Array.from(
    new Set(assets.filter((asset) => selected.has(asset.id)).flatMap((asset) => asset.tags)),
  );

  function createAndAssignProject() {
    const project = newProjectName.trim();
    if (!project || selected.size === 0) {
      alert("Please enter a project name.");
      return;
    }
    if (project === "Unassigned") return alert("Choose another project name.");
    bulkAssignProject(project);
    setNewProjectName("");
  }
  return (
    <div className="bulk">
      <p className="text-sm font-medium text-indigo-900">
        {selected.size} asset{selected.size === 1 ? "" : "s"} selected
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <BulkSelect
          label="Change category of selected assets"
          title="Change Category"
          values={categories}
          onSelect={bulkChangeCategory}
        />
        <BulkSelect
          label="Assign project to selected assets"
          title="Assign Project"
          values={[...projects, "Unassigned"]}
          onSelect={bulkAssignProject}
        />
        <details>
          <summary>Project tools</summary>
          <div className="projectTools">
            <div className="flex gap-2">
              <input
                type="text"
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.target.value)}
                placeholder="New project name"
                className="w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
              <button
                onClick={createAndAssignProject}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Assign New Project
              </button>
            </div>
            <button
              onClick={createProject}
              className="rounded-xl border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Create Project
            </button>
            <button
              onClick={() => {
                const oldName = prompt("Enter the current project name:");
                if (oldName === null) return;
                if (!projects.includes(oldName)) {
                  alert("Project not found.");
                  return;
                }
                const newName = prompt("Enter the new project name:");
                if (newName === null) return;
                renameProject(oldName, newName);
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Rename Project
            </button>
            <button
              onClick={() => {
                const projectName = prompt("Enter the project name to delete:");
                if (projectName === null) return;
                if (!projects.includes(projectName)) {
                  alert("Project not found.");
                  return;
                }
                deleteProject(projectName);
              }}
              className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              Delete Project
            </button>
          </div>
        </details>
        <div className="flex gap-2">
          <input
            type="text"
            value={newTagName}
            onChange={(event) => setNewTagName(event.target.value)}
            placeholder="New tag"
            className="w-32 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <button
            onClick={bulkAddTag}
            className="rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Add Tag
          </button>
        </div>
        <BulkSelect
          label="Remove tag from selected assets"
          title="Remove Tag"
          values={selectedTags}
          onSelect={bulkRemoveTag}
        />
        <button
          onClick={bulkDeleteAssets}
          className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          Delete Selected
        </button>
        <button
          onClick={clear}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          Clear Selection
        </button>
      </div>
    </div>
  );
}

function BulkSelect({
  label,
  title,
  values,
  onSelect,
}: {
  label: string;
  title: string;
  values: readonly string[];
  onSelect: (value: string) => void;
}) {
  return (
    <select
      value=""
      onChange={(event) => onSelect(event.currentTarget.value)}
      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
      aria-label={label}
    >
      <option value="" disabled>
        {title}
      </option>
      {values.map((value) => (
        <option key={value} value={value}>
          {value}
        </option>
      ))}
    </select>
  );
}
