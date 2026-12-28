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

export function usePreferences(initialTheme: string | null) {
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme === "dark" ? "dark" : "light");
  const [playback, setPlayback] = useState<Playback>(readPlaybackPreferences);
  const [preferenceError, setPreferenceError] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.soundvaultTheme = theme;
    try {
      localStorage.setItem("soundvault-theme", theme);

      localStorage.setItem("soundvault-playback-preferences", JSON.stringify(playback));
    } catch {
      queueMicrotask(() => setPreferenceError(true));
    }
  }, [theme, playback]);
  return {
    theme,
    setTheme,
    playback,
    setPlayback,
    preferenceError,
    resetPlaybackPreferences: () => setPlayback(defaults),
  };
}
export type Preferences = ReturnType<typeof usePreferences>;
