import { apiEnabled } from "@/features/projects/projectApi";

const tabs = [
  { id: "overview", icon: "▦", label: "Overview" },
  { id: "library", icon: "♫", label: "Audio Library" },
  { id: "projects", icon: "▧", label: "Game Projects" },
  { id: "server", icon: "◉", label: "Server Library" },
  { id: "settings", icon: "⚙", label: "Settings" },
] as const;
export type Tab = (typeof tabs)[number]["id"];
export function Sidebar({
  activeTab,
  navigate,
}: {
  activeTab: Tab;
  navigate: (tab: Tab) => void;
}) {
  return (
    <aside className="flex w-full flex-col bg-slate-950 p-5 text-white md:min-h-screen md:w-64 md:shrink-0">
      <div className="mb-10 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500 text-xl font-bold">
          S
        </div>
        <div>
          <h1 className="text-lg font-bold">SoundVault</h1>
          <p className="text-xs text-slate-400">Game audio workspace</p>
        </div>
      </div>
      <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
        Workspace
      </p>
      <nav className="space-y-2">
        {tabs
          .filter((item) => item.id !== "server" || apiEnabled)
          .map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left font-medium transition ${
                activeTab === item.id
                  ? "bg-indigo-500 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
      </nav>

      <div className="mt-auto hidden border-t border-slate-800 pt-5 text-sm text-slate-400 md:block">
        Portfolio project
      </div>
    </aside>
  );
}
