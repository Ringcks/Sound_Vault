const paths = {
  appearance: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 3v18M15 7v10M18 10v4",
  backup: "M5 17H3V5h18v12h-2M12 10v11M8 17l4 4 4-4",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v5M12 7v.4",
  check: "M4 12l5 5L20 6",
  right: "M9 5l7 7-7 7",
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  library: "M3 9v6m4-10v14m5-17v20m5-16v12m4-9v6",
  server: "M3 4h18v6H3z M3 14h18v6H3z M6 7h1m-1 10h1",
  projects: "M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18",
  settings:
    "M4 7h6m4 0h6M4 17h11m4 0h1 M14 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M19 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  menu: "M3 5h18M3 12h18M3 19h18",
  panel: "M3 4h18v16H3zM9 4v16",
  play: "M7 4v16l13-8z",
  pause: "M7 4h3v16H7zM14 4h3v16h-3z",
  previous: "M6 5v14M18 5v14L8 12z",
  next: "M18 5v14M6 5v14l10-7z",
  loop: "M16 2l4 4-4 4M20 6H8a5 5 0 0 0-5 5M8 22l-4-4 4-4M4 18h12a5 5 0 0 0 5-5",
  volume: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
  close: "M6 6l12 12M6 18 18 6",
  file: "M5 3h9l5 5v13H5zM14 3v6h5M8 15h1m2-2v4m3-3v2",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  tag: "M3 4h9l9 9-8 8-10-10zM8 8h.1",
};
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "play" || name === "pause" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
