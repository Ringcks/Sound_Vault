import { confirmAction } from "@/components/confirmAction";
import { useEffect, useState, type FormEvent } from "react";
import { Workspace } from "../server/Workspace";
import { projectApi, type ApiProject } from "./projectApi";

function message(error: unknown) {
  if (error instanceof TypeError || error instanceof DOMException) {
    return "Cannot reach the project API. Check the server and refresh the list.";
  }
  return error instanceof Error ? error.message : "Project request failed.";
}

export function ServerProjects() {
  return <Workspace>{({ role }) => <SharedProjects owner={role === "Owner"} canEdit={role !== "Viewer"} />}</Workspace>;
}

function SharedProjects({ owner, canEdit }: { owner: boolean; canEdit: boolean }) {
  const [projects, setProjects] = useState<ApiProject[]>([]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    projectApi
      .list(signal)
      .then(setProjects)
      .catch((reason) => {
        if (!controller.signal.aborted) setError(message(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [reload]);

  function refresh() {
    setError("");
    setBusy(true);
    setReload((value) => value + 1);
  }

  function reset() {
    setEditing(null);
    setName("");
    setError("");
  }

  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      reset();
      refresh();
    } catch (reason) {
      setError(message(reason));
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Enter a server project name.");
    void mutate(() => (editing ? projectApi.rename(editing, name.trim()) : projectApi.create(name.trim())));
  }

  return (
    <section
      className="mt-6 rounded-2xl border border-indigo-300 bg-white p-5"
      aria-label="Server projects"
      aria-busy={busy}
    >
      <h3 className="font-bold">Server projects</h3>
      <p className="mt-1 text-sm text-slate-500">
        Assign uploaded clips in Server Library. Browser projects stay on this device.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium">
          {error}
        </p>
      )}
      <fieldset disabled={busy} className="mt-4 disabled:opacity-60">
        <form onSubmit={submit} className="flex flex-wrap gap-3">
          <input
            disabled={!canEdit}
            aria-label="Server project name"
            placeholder="Server project name"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-w-0 basis-full sm:flex-1"
          />
          <button disabled={!canEdit} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
            {editing ? "Save server name" : "Create server project"}
          </button>
          {editing && (
            <button type="button" onClick={reset}>
              Cancel
            </button>
          )}
          <button type="button" onClick={refresh}>
            Refresh
          </button>
        </form>
        <ul className="mt-3 divide-y divide-slate-200">
          {projects.map((project) => (
            <li key={project.id} className="flex items-center gap-4 py-3 text-sm">
              <span className="flex-1 break-all font-medium">{project.name}</span>
              <button hidden={!canEdit}
                onClick={() => {
                  setEditing(project.id);
                  setName(project.name);
                  setError("");
                }}
              >
                Rename
              </button>
              <button
                hidden={!owner} className="text-red-500"
                onClick={async () => {
                  if (await confirmAction(`Delete server project "${project.name}"?`)) {
                    void mutate(() => projectApi.remove(project.id));
                  }
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </fieldset>
      {busy && <p role="status">Contacting server…</p>}
      {!busy && !error && !projects.length && (
        <p className="text-sm text-slate-500">No server projects yet.</p>
      )}
    </section>
  );
}
