import type { AudioAsset } from "../library/model";
import type { Playback } from "../settings/usePreferences";
import { Icon } from "@/components/Icon";
import { Deck, AudioPreview, localTracks } from "@/components/AudioPreview";

export function Overview({
  assets,
  projects,
  openLibrary,
  playback,
}: {
  assets: AudioAsset[];
  projects: string[];
  openLibrary: () => void;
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
  const summary = [
    ["library", "Audio assets", assets.length],
    ["file", "Audio files", assets.filter((a) => a.previewUrl).length],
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
      <div className="overviewGrid">
        <section className="surface">
          <h3>
            <Icon name="clock" />
            Recent activity
          </h3>
          {recent.length === 0 ? (
            <div className="empty">
              <Icon name="library" size={36} />
              <h4>No recent imports or edits</h4>
              <p>Import a WAV or MP3 to start auditioning clips.</p>
              <button onClick={openLibrary}>Browse assets</button>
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
        <section className="surface">
          <h3>
            <Icon name="tag" />
            Categories
          </h3>
          {categories.length === 0 && <p className="empty">No categories in use.</p>}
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
      </div>
      <section className="surface">
        <h3>
          <Icon name="projects" />
          Browser projects
        </h3>
        <div className="projectSummary">
          {projects.map((p) => (
            <div key={p}>
              <Icon name="projects" />
              <b>{p}</b>
              <span>{linked.get(p) ?? 0} assets</span>
            </div>
          ))}
          {!projects.length && <p>Create your first project in Game Projects.</p>}
        </div>
      </section>
    </>
  );
}
