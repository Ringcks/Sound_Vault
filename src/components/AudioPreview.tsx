import type { Playback } from "@/features/settings/usePreferences";

import { useState, useCallback } from "react";
export function AudioPreview({
  src,
  playback,
  showStatus = false,
}: {
  src: string;
  playback: Playback;
  showStatus?: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const configure = useCallback(
    (element: HTMLAudioElement | null) => {
      if (!element) return;
      element.volume = playback.volume;
      element.playbackRate = playback.rate;
      element.loop = playback.loop;
    },
    [playback],
  );
  return (
    <>
      <audio
        controls
        ref={configure}
        src={src}
        className={showStatus ? "h-9 w-full" : "w-full"}
        preload={showStatus ? "metadata" : undefined}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      {showStatus && (
        <p className="mt-1 text-xs text-emerald-700">{playing ? "Playing preview" : "Ready to preview"}</p>
      )}
    </>
  );
}
