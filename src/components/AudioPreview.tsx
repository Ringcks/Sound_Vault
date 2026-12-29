import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AudioAsset } from "@/features/library/model";
import { playbackRates, type Playback } from "@/features/settings/usePreferences";
import { Icon } from "./Icon";
import { workspaceFetch } from "@/features/projects/projectApi";
import { hasWaveform, Waveform } from "./Waveform";

type Track = { name: string; src: string; size?: number; blob?: Blob };
export function localTracks(assets: AudioAsset[]): Track[] {
  return assets.flatMap((a) =>
    a.previewUrl ? [{ name: a.name, src: a.previewUrl, size: a.fileData?.size, blob: a.fileData }] : [],
  );
}
const Transport = createContext({
  src: "",
  playing: false,
  choose: (_src: string) => {
    void _src;
  },
});
export function AudioPreview({ src, name }: Track) {
  const player = useContext(Transport);
  const active = player.src === src;
  const playing = active && player.playing;
  return (
    <button
      type="button"
      className="audition"
      aria-pressed={active}
      aria-label={(playing ? "Pause " : "Play ") + name}
      onClick={() => player.choose(src)}
    >
      <Icon name={playing ? "pause" : "play"} size={15} />
    </button>
  );
}
export function Deck({
  children,
  tracks,
  playback,
}: {
  children: ReactNode;
  tracks: Track[];
  playback: Playback;
}) {
  const [prefs, setPrefs] = useState(playback);
  const [chosen, setChosen] = useState("");
  const [playingSrc, setPlayingSrc] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const index = Math.max(
    0,
    tracks.findIndex((t) => t.src === chosen),
  );
  const current = tracks[index];
  const playing = playingSrc === current?.src;
  function setPlaying(active: boolean) {
    setPlayingSrc(active ? current.src : "");
  }
  const [autostart, setAutostart] = useState(false);
  function choose(src: string) {
    const el = audio.current;
    if (el?.hasAttribute("src") && current?.src === src) {
      if (el.paused) void el.play().catch(() => setPlaying(false));
      else el.pause();
    } else {
      setPlaying(false);
      setAutostart(true);
      setChosen(src);
    }
  }
  return (
    <Transport.Provider value={{ src: current?.src ?? "", playing, choose }}>
      {children}
      {current && (
        <Player
          key={current.src}
          track={current}
          audio={audio}
          prefs={prefs}
          update={(change) => setPrefs((previous) => ({ ...previous, ...change }))}
          playing={playing}
          onPlaying={setPlaying}
          requested={chosen === current.src}
          auto={autostart && chosen === current.src}
          onStarted={() => setAutostart(false)}
          toggle={() => choose(current.src)}
          previous={index > 0 ? () => choose(tracks[index - 1].src) : undefined}
          next={index + 1 < tracks.length ? () => choose(tracks[index + 1].src) : undefined}
        />
      )}
    </Transport.Provider>
  );
}
function time(n: number) {
  return (
    Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0") + "." + Math.floor((n % 1) * 10)
  );
}
function configure(el: HTMLAudioElement, value: Playback) {
  el.volume = value.volume;
  el.playbackRate = value.rate;
  el.loop = value.loop;
}
function seek(el: HTMLAudioElement | null, n: number) {
  if (el) el.currentTime = n;
}
// The player is keyed by clip. Keep only its temporary media URL alive.
// On subsequent visits the cached peaks let the native player stream ranges directly.
function usePreview(track: Track, requested: boolean) {
  const { src } = track;
  const [buffer] = useState(() => src.startsWith("http") && !hasWaveform(src));
  const [media, setMedia] = useState<{ url: string; blob: Blob }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!buffer || !requested) return;
    const controller = new AbortController();
    let url: string | undefined;
    async function load() {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]);
      const response = await workspaceFetch(src, { signal, cache: "no-store" });
      if (!response.ok) throw Error("Preview unavailable");
      const blob = await response.blob();
      signal.throwIfAborted();
      url = URL.createObjectURL(blob);
      setMedia({ url, blob });
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, buffer, requested, attempt]);

  return {
    url: buffer ? media?.url : src,
    blob: media?.blob ?? track.blob,
    loading: buffer && requested && !media && !failed,
    failed,
    retry: () => {
      setFailed(false);
      setAttempt(n => n + 1);
    },
  };
}

function Player({
  track,
  audio,
  prefs,
  update,
  playing,
  onPlaying,
  auto,
  requested,
  onStarted,
  toggle,
  previous,
  next,
}: {
  track: Track;
  audio: React.RefObject<HTMLAudioElement | null>;
  prefs: Playback;
  update: (change: Partial<Playback>) => void;
  playing: boolean;
  onPlaying: (active: boolean) => void;
  auto: boolean;
  requested: boolean;
  onStarted: () => void;
  toggle: () => void;
  previous?: () => void;
  next?: () => void;
}) {
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (audio.current) configure(audio.current, prefs);
  }, [audio, prefs]);
  const preview = usePreview(track, requested);
  const remote = preview.url?.startsWith("http");
  return (
    <div className="deck" role="region" aria-label="Audio player">
      <audio
        ref={audio}
        src={preview.url}
        crossOrigin={remote ? "use-credentials" : undefined}
        autoPlay={auto && !!preview.url}
        preload={remote && !auto ? "none" : "metadata"}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          configure(el, prefs);
          setDuration(Number.isFinite(el.duration) ? el.duration : 0);
        }}
        onPlaying={() => {
          onPlaying(true);
          onStarted();
        }}
        onPause={() => onPlaying(false)}
        onEnded={() => onPlaying(false)}
        onError={() => {
          onPlaying(false);
          onStarted();
          setError(true);
        }}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
      />
      <div className="trackInfo">
        <b title={track.name}>{track.name}</b>
        {preview.failed ? (
          <button onClick={preview.retry}>Retry preview</button>
        ) : error ? (
          <p role="alert">Unable to play this file.</p>
        ) : (
          <p>{preview.loading ? "Loading preview…" : playing ? "Playing preview" : "Ready to preview"}</p>
        )}
      </div>
      <div className="transport">
        <button aria-label="Previous clip" disabled={!previous} onClick={previous}>
          <Icon name="previous" />
        </button>
        <button
          className="primary"
          aria-label={playing ? "Pause preview" : "Play preview"}
          onClick={toggle}
          disabled={error || preview.loading || preview.failed}
        >
          <Icon name={playing ? "pause" : "play"} />
        </button>
        <button aria-label="Next clip" disabled={!next} onClick={next}>
          <Icon name="next" />
        </button>
      </div>
      <div className="timeline">
        <Waveform
          src={track.src}
          duration={duration}
          blob={preview.blob}
          loading={preview.loading}
          size={preview.blob?.size ?? track.size}
          position={position}
          seek={(n) => seek(audio.current, n)}
        />
        <div>
          <span>{time(position)}</span>
          <span>{duration ? time(duration) : "–:––"}</span>
        </div>
      </div>
      <div className="transport extras">
        <button
          aria-label="Loop preview"
          aria-pressed={prefs.loop}
          onClick={() => update({ loop: !prefs.loop })}
        >
          <Icon name="loop" />
        </button>
        <select
          aria-label="Preview speed"
          value={prefs.rate}
          onChange={(e) => update({ rate: Number(e.target.value) })}
        >
          {playbackRates.map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <Icon name="volume" />
        <input
          aria-label="Preview volume"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={prefs.volume}
          onChange={(e) => update({ volume: Number(e.target.value) })}
        />
      </div>
    </div>
  );
}
