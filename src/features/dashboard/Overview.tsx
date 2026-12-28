import type { AudioAsset } from "@/features/library/model";

export function Overview({ assets, openLibrary }: { assets: AudioAsset[]; openLibrary: () => void }) {
  const unassignedCount = assets.filter(
    (asset) => !asset.project.trim() || asset.project === "Unassigned",
  ).length;
  const categoryCount = new Set(assets.map((asset) => asset.category)).size;
  const projectCount = new Set(
    assets.map((asset) => asset.project.trim()).filter((project) => project && project !== "Unassigned"),
  ).size;
  const recentAssets = [...assets]
    .filter((asset) => asset.createdAt || asset.updatedAt)
    .sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0))
    .slice(0, 5);
  return (
    <div>
      <header className="mb-8">
        <p className="text-sm text-slate-500">SoundVault / Overview</p>

        <h2 className="mt-1 text-3xl font-bold tracking-tight">Overview</h2>
        <p className="mt-2 text-slate-500">Your game audio workspace at a glance.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Audio Assets"
          value={String(assets.length)}
          detail="Items in your library"
          icon="♫"
          color="indigo"
        />
        <MetricCard
          title="Unassigned Assets"
          value={String(unassignedCount)}
          detail="Not linked to a project yet"
          icon="?"
          color="amber"
        />
        <MetricCard
          title="Categories Used"
          value={String(categoryCount)}
          detail="Different audio types"
          icon="▤"
          color="emerald"
        />
        <MetricCard
          title="Linked Projects"
          value={String(projectCount)}
          detail="Projects with assigned audio"
          icon="⌂"
          color="violet"
        />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="text-lg font-bold">Welcome to SoundVault</h3>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Manage your game audio assets, preview sounds, and organize them by project.
        </p>
        <button
          onClick={openLibrary}
          className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Open Audio Library
        </button>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Recent Audio Activity</h2>
            <p className="mt-1 text-sm text-slate-500">Your latest imported and edited audio assets.</p>
          </div>
          <button onClick={openLibrary} className="text-sm font-medium text-blue-600 hover:text-blue-700">
            View All Assets
          </button>
        </div>
        {recentAssets.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {recentAssets.map((asset) => {
              const wasEdited = Boolean(
                asset.updatedAt && (!asset.createdAt || asset.updatedAt > asset.createdAt),
              );
              const activityTime = asset.updatedAt ?? asset.createdAt ?? 0;
              return (
                <div key={asset.id} className="flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{asset.name}</p>
                    <p className="mt-1 truncate text-xs text-slate-500">{asset.fileName}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="text-xs font-medium text-slate-600">
                      {wasEdited ? "Edited" : "Added"}
                    </span>
                    <p className="mt-1 text-xs text-slate-400">{new Date(activityTime).toLocaleString()}</p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-slate-400">
            No recent activity yet. Import an audio file or edit an asset to see it here.
          </p>
        )}
      </div>
    </div>
  );
}
function MetricCard({
  title,
  value,
  detail,
  icon,
  color,
}: {
  title: string;
  value: string;
  detail: string;
  icon: string;
  color: "indigo" | "amber" | "emerald" | "violet";
}) {
  const iconColors = {
    indigo: "bg-indigo-100 text-indigo-700",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    violet: "bg-violet-100 text-violet-700",
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold ${iconColors[color]}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-4 break-words text-2xl font-bold tracking-tight">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{detail}</p>
    </div>
  );
}
