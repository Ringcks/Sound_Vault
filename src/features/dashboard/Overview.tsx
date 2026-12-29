import type { AudioAsset } from "../library/model";
import type { Playback } from "../settings/usePreferences";
import { Icon } from "@/components/Icon";
import { Deck, AudioPreview, localTracks } from "@/components/AudioPreview";

export function Overview({
  assets,
  projects,
  openLibrary,
  openProject,
  playback,
}: {
  assets: AudioAsset[];
  projects: string[];
  openLibrary: () => void;
  openProject: (name: string) => void;
  playback: Playback;
}) {
  const counts = new Map<string, number>();
  const linked = new Map<string, number>();
  for (const a of assets) {
    counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
    linked.set(a.project, (linked.get(a.project) ?? 0) + 1);
  }
  const categories = [...counts].sort((a, b) => b[1] - a[1]);
  const recent = assets
    .filter((a) => a.createdAt || a.updatedAt)
    .sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0))
    .slice(0, 6);
  const imported = assets.filter((a) => a.fileData).length;
  const summary = [
    ["library", "Asset records", assets.length],
    ["file", "Imported files", imported],
    ["projects", "Projects", projects.length],
    ["tag", "Unassigned", assets.filter((a) => !a.project.trim() || a.project === "Unassigned").length],
  ] as const;
  return (
    <>
      <header className="titlebar">
        <div>
          <small>Browser workspace</small>
          <h2>Overview</h2>
        </div>
        <button className="primary" onClick={openLibrary}>
          <Icon name="library" />
          Open Audio Library
        </button>
      </header>
      <div className="metrics">
        {summary.map(([icon, label, n]) => (
          <div key={label}>
            <Icon name={icon} size={20} />
            <span>{label}</span>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <p className="metricNote">
        Asset records include {assets.length - imported} metadata-only{" "}
        {assets.length - imported === 1 ? "entry" : "entries"}. Imported files have audio stored in this
        browser.
      </p>
      <div className={categories.length ? "overviewGrid" : "my-4"}>
        <section className="surface">
          <h3>
            <Icon name="clock" />
            Recent activity
          </h3>
          {recent.length === 0 ? (
            <div className="empty">
              <Icon name="library" size={36} />
              <h4>Ready for your first import</h4>
              <p>Open the library to import WAV or MP3 files. Recent edits will appear here.</p>
            </div>
          ) : (
            <Deck tracks={localTracks(recent)} playback={playback}>
              {recent.map((a) => (
                <div className="recent" key={a.id}>
                  {a.previewUrl ? <AudioPreview src={a.previewUrl} name={a.name} /> : <Icon name="file" />}
                  <div className="min-w-0 flex-1">
                    <b>{a.name}</b>
                    <p>
                      {a.category} · {a.project}
                    </p>
                  </div>
                  <time>
                    {new Date((a.updatedAt ?? a.createdAt)!).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                  </time>
                </div>
              ))}
            </Deck>
          )}
        </section>
        {categories.length > 0 && (
          <section className="surface">
            <h3>
              <Icon name="tag" />
              Categories
            </h3>

            {categories.map(([label, n]) => (
              <div className="category" key={label}>
                <div>
                  {label}
                  <b>{n}</b>
                </div>
                <div>
                  <i style={{ width: (n / assets.length) * 100 + "%" }} />
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
      <section className="surface">
        <h3>
          <Icon name="projects" />
          Browser projects
        </h3>
        <div className="projectSummary">
          {projects.map((p) => (
            <button key={p} onClick={() => openProject(p)}>
              <Icon name="projects" />
              <b>{p}</b>
              <span>
                {linked.get(p) ?? 0} {linked.get(p) === 1 ? "asset" : "assets"}
              </span>
              <Icon name="right" size={15} />
            </button>
          ))}
          {!projects.length && <p>Create your first project in Game Projects.</p>}
        </div>
      </section>
    </>
  );
}
