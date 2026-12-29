import { useEffect, useRef, useState } from "react";

const cache = new Map<string, Float32Array>();
export function hasWaveform(src: string) {
  return cache.has(src);
}

// Keep a compact peak envelope only. Decoded audio is released after this pass.
async function peaks(src: string, blob: Blob | undefined, signal: AbortSignal) {
  const cached = cache.get(src);
  if (cached) return cached;
  // Only read browser-owned blobs. Remote playback must never trigger a second media request.
  if (!blob) throw Error("Missing preview data");
  const bytes = await blob.arrayBuffer();
  signal.throwIfAborted();
  const context = new OfflineAudioContext(1, 1, 16000);
  const audio = await context.decodeAudioData(bytes);
  signal.throwIfAborted();
  const values = new Float32Array(480);
  for (let ch = 0; ch < audio.numberOfChannels; ch++) {
    const data = audio.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const bucket = Math.floor((i * values.length) / data.length);
      values[bucket] = Math.max(values[bucket], Math.abs(data[i]));
    }
  }
  if (cache.size >= 12) cache.delete(cache.keys().next().value!);
  cache.set(src, values);
  return values;
}
export function Waveform({
  src,
  blob,
  loading,
  duration,
  size,
  position,
  seek,
}: {
  src: string;
  blob?: Blob;
  loading: boolean;
  duration: number;
  size?: number;
  position: number;
  seek: (n: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const allowed = duration > 0 && duration <= 300 && (size ?? 0) <= 25 * 1024 * 1024;
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    peaks(src, blob, controller.signal)
      .then((values) => {
        const ctx = canvas.current?.getContext("2d");
        if (controller.signal.aborted) return;
        if (!ctx) throw Error("Canvas unavailable");
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.fillStyle = getComputedStyle(ctx.canvas).getPropertyValue("--accent").trim();
        const scale = 39 / (Math.max(...values) || 1);
        values.forEach((value, i) => {
          const h = value * scale;
          ctx.fillRect(i * 3, 40 - h, 2, 2 * h);
        });
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("failed");
      });
    return () => controller.abort();
  }, [attempt, allowed, src, blob]);
  return (
    <div className="wave">
      <canvas aria-hidden="true" ref={canvas} width={1440} height={80} />
      <i style={{ width: (duration ? position / duration : 0) * 100 + "%" }} />
      <input
        aria-label="Seek audio"
        aria-valuetext={position.toFixed(1) + " seconds"}
        type="range"
        min={0}
        max={duration || 1}
        step="any"
        disabled={!duration}
        value={position}
        onChange={(e) => seek(Number(e.target.value))}
      />
      {(loading || (allowed && status === "loading")) && <small role="status">Loading waveform…</small>}
      {allowed && status === "failed" && (
        <button type="button" onClick={() => {
          setStatus("loading");
          retry(n => n + 1);
        }}>
          Retry waveform
        </button>
      )}
      {duration > 0 && !allowed && <small>Waveform exceeds preview limits</small>}
    </div>
  );
}
