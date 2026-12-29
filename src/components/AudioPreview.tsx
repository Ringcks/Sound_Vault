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
  const [status, setStatus] = useState<"ready" | "playing" | "error">("ready");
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
        crossOrigin={src.startsWith("http") ? "anonymous" : undefined}
        ref={configure}
        src={src}
        className={showStatus ? "h-9 w-full" : "w-full"}
        preload={showStatus ? "metadata" : undefined}
        onPlaying={() => setStatus("playing")}
        onPause={(event) => setStatus(event.currentTarget.error ? "error" : "ready")}
        onError={() => setStatus("error")}
      />
      {status === "error" ? (
        <p role="alert" className="mt-1 text-xs">
          Unable to play this file. Check the audio format or try another copy.
        </p>
      ) : (
        showStatus && (
          <p className="mt-1 text-xs text-emerald-700">
            {status === "playing" ? "Playing preview" : "Ready to preview"}
          </p>
        )
      )}
    </>
  );
}
