import { useEffect, useRef, useState } from "react";

const cache = new Map<string, Float32Array>();
// Keep a compact peak envelope only. Decoded audio is released after this pass.
async function peaks(src: string, signal: AbortSignal) {
  const cached = cache.get(src);
  if (cached) return cached;
  const response = await fetch(src, { signal, credentials: "include" });
  if (!response.ok) throw Error();
  const bytes = await response.arrayBuffer();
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
  duration,
  size,
  position,
  seek,
}: {
  src: string;
  duration: number;
  size?: number;
  position: number;
  seek: (n: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [enabled, enable] = useState(!src.startsWith("http") || cache.has(src));
  const [failed, fail] = useState(false);
  const allowed = duration > 0 && duration <= 300 && (size ?? 0) <= 25 * 1024 * 1024;
  useEffect(() => {
    if (!enabled || !allowed) return;
    const controller = new AbortController();
    peaks(src, controller.signal)
      .then((values) => {
        const ctx = canvas.current?.getContext("2d");
        if (!ctx || controller.signal.aborted) return;
        ctx.fillStyle = getComputedStyle(ctx.canvas).getPropertyValue("--accent").trim();
        const scale = 39 / (Math.max(...values) || 1);
        values.forEach((value, i) => {
          const h = value * scale;
          ctx.fillRect(i * 3, 40 - h, 2, 2 * h);
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [enabled, allowed, src]);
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
      {!enabled && allowed && (
        <button type="button" title="Download this clip to draw its waveform" onClick={() => enable(true)}>
          Load waveform
        </button>
      )}
      {failed && <small>Waveform unavailable</small>}
    </div>
  );
}
