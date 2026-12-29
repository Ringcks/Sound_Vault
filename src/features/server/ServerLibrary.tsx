import { confirmAction } from "@/components/confirmAction";
import { useEffect, useState, type FormEvent } from "react";
import { AudioPreview, Deck } from "@/components/AudioPreview";
import type { Playback } from "../settings/usePreferences";
import { categories } from "../library/model";
import { projectApi, type ApiProject } from "../projects/projectApi";
import { Workspace } from "./Workspace";
import { download, edit, list, remove, stream, upload, type Clip } from "./assets";

const input = "min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2";
const primary = "rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50";
const panel = "flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4";

function ProjectOptions({ projects }: { projects: ApiProject[] }) {
  return projects.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
}

function Editor({
  clips,
  projects,
  close,
  run,
}: {
  clips: Clip[];
  projects: ApiProject[];
  close: () => void;
  run: (action: () => Promise<unknown>) => void;
}) {
  const single = clips.length === 1 ? clips[0] : undefined;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? "").trim();
    const project = field("project");
    const tags = field("tags");
    run(() =>
      edit(
        clips.map((a) => a.id),
        {
          ...(single && { name: field("name"), notes: field("notes") }),
          category: field("category") || undefined,
          projectId: project || undefined,
          unassign: project === "" && (single !== undefined || data.has("unassign")),
          tags:
            single && tags === single.tags.join(", ")
              ? undefined
              : single || tags
                ? tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
                : undefined,
        },
      ),
    );
  }
  return (
    <form className={panel} onSubmit={submit}>
      <h3 className="w-full font-bold">
        {single ? "Edit server clip" : "Edit selected clips · Blank fields stay unchanged"}
      </h3>
      {single && (
        <input
          className={input}
          name="name"
          aria-label="Clip name"
          defaultValue={single.name}
          required
          maxLength={255}
        />
      )}
      <input
        className={input}
        name="category"
        aria-label="Clip category"
        placeholder="Category"
        list="categories"
        defaultValue={single?.category}
        required={!!single}
        maxLength={40}
      />
      <select
        className={input}
        name="project"
        aria-label="Clip project"
        defaultValue={single?.projectId ?? ""}
      >
        <option value="">{single ? "No project" : "Keep project"}</option>
        <ProjectOptions projects={projects} />
      </select>
      {!single && (
        <label>
          <input type="checkbox" name="unassign" /> Unassign if no project chosen
        </label>
      )}
      <input
        className={input}
        name="tags"
        aria-label="Replace tags"
        placeholder="Replace tags (comma separated)"
        defaultValue={single?.tags.join(", ")}
      />
      {single && (
        <textarea
          className={input}
          aria-label="Clip notes"
          name="notes"
          placeholder="Notes"
          defaultValue={single.notes}
          maxLength={4000}
        />
      )}
      <button className={primary}>Save changes</button>
      <button type="button" onClick={close}>
        Cancel
      </button>
    </form>
  );
}

export function ServerLibrary({ playback }: { playback: Playback }) {
  return <Workspace>{({ role }) => <Clips playback={playback} owner={role === "Owner"} canEdit={role !== "Viewer"} />}</Workspace>;
}

function Clips({ playback, owner, canEdit }: { playback: Playback; owner: boolean; canEdit: boolean }) {
  const [query, setQuery] = useState("");
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState<Awaited<ReturnType<typeof list>>>();
  const [projects, setProjects] = useState<ApiProject[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Clip[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    Promise.all([list(query, signal), projectApi.list(signal)])
      .then(([result, names]) => {
        if (controller.signal.aborted) return;
        setPage(result);
        setProjects(names);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof TypeError
              ? "Server unavailable. Check the API and refresh, or open Audio Library to use this device."
              : reason instanceof Error
                ? reason.message
                : "Could not load clips.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [query, reload]);

  function refresh(next = query) {
    setBusy(true);
    setError("");
    setPage(undefined);
    setSelected([]);
    setEditing([]);
    setQuery(next);
    setReload((n) => n + 1);
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      refresh();
    } catch (reason) {
      setError(
        (reason instanceof Error ? reason.message : "Request failed.") +
          " Refresh before retrying. Earlier files may have changed.",
      );
      setBusy(false);
    }
  }

  async function discard(ids: string[]) {
    if (
      await confirmAction("Permanently delete " + ids.length + " server audio file(s) and their metadata?")
    ) {
      void run(() => remove(ids));
    }
  }

  function move(number: number) {
    const params = new URLSearchParams(query);
    params.set("page", String(number));
    refresh(params.toString());
  }

  return (
    <div className="server space-y-4 text-sm">
      <header className="titlebar">
        <div>
          <small>Server · PostgreSQL</small>
          <h2>Server Library</h2>
        </div>
        <button disabled={busy} onClick={() => refresh()}>
          Refresh
        </button>
      </header>
      {busy && <p role="status">Contacting server…</p>}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-950">
          {error}
        </p>
      )}
      <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-60">
        <div hidden={!canEdit} className={panel}>
          <label className="flex flex-wrap items-center gap-3 font-semibold">
            Upload WAV or MP3 · 25 MiB each
            <input
              className="min-w-0 file:rounded-lg file:bg-indigo-600 file:px-4 file:py-2 file:text-white"
              type="file"
              multiple
              accept=".wav,.mp3"
              disabled={!page || !canEdit}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) void run(() => upload(files));
              }}
            />
          </label>
        </div>
        <datalist id="categories">
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
        <form
          className={panel + " serverFilters"}
          onSubmit={(e) => {
            e.preventDefault();
            const params = new URLSearchParams();
            new FormData(e.currentTarget).forEach((v, k) => {
              if (v) params.set(k, String(v));
            });
            refresh(params.toString());
          }}
          onReset={() => refresh("")}
        >
          <input
            className={input}
            type="search"
            name="search"
            aria-label="Search server"
            placeholder="Search clips…"
            maxLength={255}
          />
          <input
            className={input}
            list="categories"
            name="category"
            aria-label="Filter category"
            placeholder="Exact category"
            maxLength={40}
          />
          <input
            className={input}
            name="tag"
            aria-label="Filter tag"
            placeholder="Exact tag"
            maxLength={64}
          />
          <select className={input} name="projectId" aria-label="Filter project">
            <option value="">All projects</option>
            <ProjectOptions projects={projects} />
          </select>
          <button className={primary}>Apply filters</button>
          <button type="reset">Reset</button>
        </form>
        {page && (
          <Deck playback={playback} tracks={page.items.map((a) => ({ src: stream(a.id), name: a.name }))}>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                {page.total} {page.total === 1 ? "result" : "results"}
                {(page.page > 1 || page.total > page.pageSize) && " · Page " + page.page}
              </span>
              {(page.page > 1 || page.total > page.pageSize) && (
                <>
                  <button
                    disabled={page.page === 1}
                    className="disabled:opacity-40"
                    onClick={() => move(page.page - 1)}
                  >
                    Previous
                  </button>
                  <button
                    disabled={page.page * page.pageSize >= page.total}
                    className="disabled:opacity-40"
                    onClick={() => move(page.page + 1)}
                  >
                    Next
                  </button>
                </>
              )}
              {!!selected.length && (
                <>
                  <button
                    className={primary}
                    onClick={() => setEditing(page.items.filter((a) => selected.includes(a.id)))}
                  >
                    Edit selected ({selected.length})
                  </button>
                  <button hidden={!owner} className="text-red-600" onClick={() => discard(selected)}>
                    Delete selected
                  </button>
                </>
              )}
            </div>
            {!!editing.length && (
              <Editor
                key={editing.map((a) => a.id).join()}
                clips={editing}
                projects={projects}
                close={() => setEditing([])}
                run={run}
              />
            )}
            {!page.items.length && (
              <p className="empty surface">No clips on this page. Upload audio or reset the filters.</p>
            )}
            {page.items.map((a) => (
              <article key={a.id} data-selected={selected.includes(a.id)} className={panel}>
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  aria-label={"Select " + a.name}
                  checked={selected.includes(a.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked ? [...selected, a.id] : selected.filter((id) => id !== a.id),
                    )
                  }
                />
                <AudioPreview name={a.name} src={stream(a.id)} />
                <div className="serverDetails">
                  <div>
                    <h3>{a.name}</h3>
                    <p>{a.fileName}</p>
                    {a.notes && <p>{a.notes}</p>}
                  </div>
                  <span>{a.category}</span>
                  <span>{projects.find((p) => p.id === a.projectId)?.name ?? "No project"}</span>
                  <div className="flex flex-wrap gap-1">
                    {a.tags.map((t) => (
                      <span key={t} className="bg-slate-100 px-2 py-1 text-xs text-slate-600">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                <a className="underline" href={download(a.id)} download aria-label={"Download " + a.name}>Download</a>
                <button hidden={!canEdit} onClick={() => setEditing([a])}>Edit</button>
                <button hidden={!owner} className="text-red-600" onClick={() => discard([a.id])}>
                  Delete
                </button>
              </article>
            ))}
          </Deck>
        )}
      </fieldset>
    </div>
  );
}
