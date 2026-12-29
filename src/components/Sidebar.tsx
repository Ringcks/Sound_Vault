import { useState } from "react";
import { apiEnabled } from "@/features/projects/projectApi";
import { Icon } from "./Icon";
const tabs = {
  overview: "Overview",
  library: "Audio Library",
  server: "Server Library",
  projects: "Game Projects",
  settings: "Settings",
};
export type Tab = keyof typeof tabs;
export function Sidebar({ activeTab, navigate }: { activeTab: Tab; navigate: (tab: Tab) => void }) {
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <aside
      className={"rail" + (collapsed ? " folded" : "") + (open ? " expanded" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className="brand">
        <span className="mark">
          <Icon name="library" size={25} />
        </span>
        <h1>SoundVault</h1>
        <button
          className="collapseBtn"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setCollapsed(!collapsed)}
        >
          <Icon name="panel" />
        </button>
        <button
          className="menuBtn"
          aria-label="Navigation"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? "close" : "menu"} />
        </button>
      </div>
      <nav aria-label="Workspace">
        <small>Workspace</small>
        {(Object.keys(tabs) as Tab[])
          .filter((t) => t !== "server" || apiEnabled)
          .map((t) => (
            <button
              key={t}
              title={tabs[t]}
              aria-label={tabs[t]}
              aria-current={activeTab === t ? "page" : undefined}
              onClick={() => {
                navigate(t);
                setOpen(false);
                window.scrollTo(0, 0);
              }}
            >
              <Icon name={t} />
              <span>{tabs[t]}</span>
            </button>
          ))}
      </nav>
    </aside>
  );
}
