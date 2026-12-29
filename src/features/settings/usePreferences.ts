import { useEffect, useState } from "react";
export const playbackRates = [0.5, 0.75, 1, 1.25, 1.5, 2];
const defaults = { volume: 0.8, rate: 1, loop: false };
export type Playback = typeof defaults;
function readPlaybackPreferences(): Playback {
  try {
    const saved = localStorage.getItem("soundvault-playback-preferences");
    if (!saved) return defaults;
    const { volume, rate, loop } = JSON.parse(saved);
    return {
      volume: typeof volume === "number" ? Math.min(1, Math.max(0, volume)) : defaults.volume,
      rate: typeof rate === "number" && playbackRates.includes(rate) ? rate : defaults.rate,
      loop: typeof loop === "boolean" ? loop : defaults.loop,
    };
  } catch (error) {
    console.warn("Could not read SoundVault playback preferences:", error);
    return defaults;
  }
}

export const accents = ["Violet", "Iris", "Orchid"] as const;
type Accent = (typeof accents)[number];
function readAccent(): Accent {
  try {
    const value = localStorage.getItem("soundvault-accent");
    return accents.find((name) => name === value) ?? "Violet";
  } catch {
    return "Violet";
  }
}

export function usePreferences(initialTheme: string | null) {
  const [theme, applyTheme] = useState<"light" | "dark">(initialTheme === "light" ? "light" : "dark");
  const [playback, applyPlayback] = useState<Playback>(readPlaybackPreferences);
  const [accent, applyAccent] = useState(readAccent);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState<Record<string, string>>({});

  useEffect(() => {
    document.documentElement.dataset.soundvaultTheme = theme;
    document.documentElement.dataset.accent = accent;
  }, [theme, accent]);

  // Never write defaults on mount or overwrite another tab's unrelated setting.
  function save(changes: Record<string, string>) {
    const failed: Record<string, string> = {};
    for (const [key, value] of Object.entries(changes)) {
      try {
        localStorage.setItem(key, value);
      } catch {
        failed[key] = value;
      }
    }
    setPending(failed);
    setSaved(Object.keys(failed).length === 0);
  }

  function setTheme(value: "light" | "dark") {
    applyTheme(value);
    save({ ...pending, "soundvault-theme": value });
  }

  function setPlayback(value: Playback) {
    applyPlayback(value);
    save({ ...pending, "soundvault-playback-preferences": JSON.stringify(value) });
  }

  return {
    theme,
    accent,
    saved,
    setAccent(value: Accent) {
      applyAccent(value);
      save({ ...pending, "soundvault-accent": value });
    },
    setTheme,
    playback,
    setPlayback,
    preferenceError: Object.keys(pending).length > 0,
    retryPreferences: () => save(pending),
    resetPlaybackPreferences: () => setPlayback(defaults),
  };
}
export type Preferences = ReturnType<typeof usePreferences>;
