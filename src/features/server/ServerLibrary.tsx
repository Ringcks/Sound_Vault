import { useEffect, useState, type FormEvent } from "react";
import { AudioPreview } from "@/components/AudioPreview";
import type { Playback } from "../settings/usePreferences";
import { categories } from "../library/model";
import { projectApi, type ApiProject } from "../projects/projectApi";
import { edit, list, remove, stream, upload, type Clip } from "./assets";

const input = "min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2";
const primary =
  "rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50";
const panel =
  "flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4";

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
          unassign:
            project === "" && (single !== undefined || data.has("unassign")),
          tags:
            single && tags === single.tags.join(", ") ? undefined : single || tags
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
        {single
          ? "Edit server clip"
          : "Edit selected clips · Blank fields stay unchanged"}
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
          <input type="checkbox" name="unassign" /> Unassign if no project
          chosen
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
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    Promise.all([list(query, signal), projectApi.list(signal)])
      .then(([result, names]) => {
        if (controller.signal.aborted) return;
        setPage(result);
        setProjects(names);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof Error ? reason.message : "Could not load clips.",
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

  function discard(ids: string[]) {
    if (
      window.confirm(
        "Permanently delete " +
          ids.length +
          " server audio file(s) and their metadata?",
      )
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
    <div className="space-y-4 text-sm">
      <h2 className="text-3xl font-bold">Server Library</h2>
      <p>
        PostgreSQL and server disk · Manage server projects in Game Projects.
        Your browser library stays separate.
      </p>
      {busy && <p role="status">Contacting server…</p>}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-950">
          {error}
        </p>
      )}
      <fieldset
        disabled={busy}
        className="min-w-0 space-y-4 disabled:opacity-60"
      >
        <div className={panel}>
          <label className="flex flex-wrap items-center gap-3 font-semibold">
            Upload WAV or MP3 · 25 MiB each
            <input
              className="min-w-0 file:rounded-lg file:bg-indigo-600 file:px-4 file:py-2 file:text-white"
              type="file"
              multiple
              accept=".wav,.mp3"
              disabled={!page}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) void run(() => upload(files));
              }}
            />
          </label>
          <button className="ml-auto underline" onClick={() => refresh()}>
            Refresh
          </button>
        </div>
        <datalist id="categories">
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
        <form
          className={panel}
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
          <select
            className={input}
            name="projectId"
            aria-label="Filter project"
          >
            <option value="">All projects</option>
            <ProjectOptions projects={projects} />
          </select>
          <button className={primary}>Apply filters</button>
          <button type="reset">Reset</button>
        </form>
        {page && (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <span>
                {page.total} results · Page {page.page}
              </span>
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
              {!!selected.length && (
                <>
                  <button
                    className={primary}
                    onClick={() =>
                      setEditing(
                        page.items.filter((a) => selected.includes(a.id)),
                      )
                    }
                  >
                    Edit selected ({selected.length})
                  </button>
                  <button
                    className="text-red-600"
                    onClick={() => discard(selected)}
                  >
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
              <p>No clips on this page. Upload audio or reset the filters.</p>
            )}
            {page.items.map((a) => (
              <article key={a.id} className={panel}>
                <input
                  type="checkbox"
                  aria-label={"Select " + a.name}
                  checked={selected.includes(a.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, a.id]
                        : selected.filter((id) => id !== a.id),
                    )
                  }
                />
                <div className="min-w-40 flex-1 break-words">
                  <h3 className="font-bold">{a.name}</h3>
                  <p>
                    {a.category} ·{" "}
                    {projects.find((p) => p.id === a.projectId)?.name ??
                      "No project"}
                  </p>
                  <p className="text-slate-500">
                    {a.fileName} · {a.tags.join(", ")}
                  </p>
                  <p>{a.notes}</p>
                </div>
                <div className="w-full sm:w-64">
                  <AudioPreview
                    src={stream(a.id)}
                    playback={playback}
                    showStatus
                  />
                </div>
                <button onClick={() => setEditing([a])}>Edit</button>
                <button
                  className="text-red-600"
                  onClick={() => discard([a.id])}
                >
                  Delete
                </button>
              </article>
            ))}
          </>
        )}
      </fieldset>
    </div>
  );
}
