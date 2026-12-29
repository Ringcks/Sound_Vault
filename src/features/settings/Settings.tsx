import { useState } from "react";
import { Icon } from "@/components/Icon";
import type { Library } from "@/features/library/model";
import { apiEnabled } from "../projects/projectApi";
import { accents, playbackRates, type Preferences } from "./usePreferences";
import { exportLibraryMetadata } from "./exportMetadata";

const sections = [
  ["appearance", "Appearance"],
  ["volume", "Audio Playback"],
  ["server", "Library & Storage"],
  ["backup", "Backup & Data"],
  ["info", "About"],
] as const;

function Appearance({ preferences: p }: { preferences: Preferences }) {
  return (
    <>
      <p>Choose how SoundVault looks in this browser.</p>
      <div className="themes">
        {(["dark", "light"] as const).map((t) => (
          <button key={t} aria-pressed={p.theme === t} onClick={() => p.setTheme(t)}>
            <span aria-hidden="true" className="themeSample" data-soundvault-theme={t}>
              <span className="miniSide">
                <Icon name="library" />
                <i />
                <i />
                <i />
              </span>
              <span className="miniContent">
                <b />
                <i />
                <i />
                <i />
              </span>
            </span>
            <span>
              {t === "dark" ? "Dark" : "Light"}
              {p.theme === t && <Icon name="check" size={17} />}
            </span>
          </button>
        ))}
      </div>
      <fieldset className="swatches">
        <legend>Accent colour</legend>
        {accents.map((name) => (
          <button
            key={name}
            data-swatch={name}
            aria-pressed={p.accent === name}
            onClick={() => p.setAccent(name)}
          >
            <i />
            {name}
          </button>
        ))}
      </fieldset>
    </>
  );
}

function PlaybackSettings({ preferences: p }: { preferences: Preferences }) {
  const { playback: v, setPlayback } = p;
  return (
    <>
      <p>Starting settings for the preview player.</p>
      <div className="prefRow">
        <label htmlFor="default-volume">Default volume</label>
        <div className="volumeSetting">
          <input
            id="default-volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={v.volume}
            onChange={(e) => setPlayback({ ...v, volume: Number(e.target.value) })}
          />
          <span>{Math.round(v.volume * 100)}%</span>
        </div>
      </div>
      <div className="prefRow">
        <label htmlFor="playback-speed">Default playback speed</label>
        <select
          id="playback-speed"
          value={v.rate}
          onChange={(e) => setPlayback({ ...v, rate: Number(e.target.value) })}
        >
          {playbackRates.map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </div>
      <label className="prefRow">
        Loop audio previews by default
        <input
          type="checkbox"
          checked={v.loop}
          onChange={(e) => setPlayback({ ...v, loop: e.target.checked })}
        />
      </label>
      <button className="mt-5" onClick={p.resetPlaybackPreferences}>
        Reset playback defaults
      </button>
    </>
  );
}

export function Settings({
  library,
  preferences,
  storageMessage,
}: {
  library: Pick<Library, "assets" | "projects">;
  preferences: Preferences;
  storageMessage: string;
}) {
  const [section, setSection] = useState<(typeof sections)[number]>(sections[0]);
  const [exported, setExported] = useState(false);
  const [id, title] = section;
  const { assets, projects } = library;
  const files = assets.filter((a) => a.fileData);
  const bytes = files.reduce((total, a) => total + (a.fileData?.size ?? 0), 0);
  return (
    <div className="settings">
      <header className="titlebar">
        <div>
          <small>Workspace</small>
          <h2>Settings</h2>
        </div>
        <span className="saveState" aria-live="polite">
          {preferences.preferenceError ? (
            "Unsaved preferences"
          ) : preferences.saved ? (
            <>
              <Icon name="check" size={16} />
              Saved in this browser
            </>
          ) : (
            "Preferences save automatically"
          )}
        </span>
      </header>
      <div className="prefLayout surface">
        <nav aria-label="Settings sections">
          {sections.map((item) => (
            <button
              key={item[0]}
              aria-current={item === section ? "page" : undefined}
              onClick={() => setSection(item)}
            >
              <Icon name={item[0]} />
              {item[1]}
            </button>
          ))}
        </nav>
        <section className="prefContent" aria-labelledby="pref-title">
          <h3 id="pref-title">{title}</h3>
          {id === "appearance" && <Appearance preferences={preferences} />}
          {id === "volume" && <PlaybackSettings preferences={preferences} />}
          {id === "server" && (
            <>
              <p>{storageMessage}. Counts cover this browser only.</p>
              <dl>
                {[
                  ["Asset records", assets.length],
                  ["Imported audio files", files.length],
                  [
                    "Audio data",
                    bytes < 1048576
                      ? (bytes / 1024).toFixed(1) + " KiB"
                      : (bytes / 1048576).toFixed(1) + " MiB",
                  ],
                  ["Browser projects", projects.length],
                ].map(([key, value]) => (
                  <div className="prefRow" key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p>Clearing site data removes this library. Keep your original audio files.</p>
            </>
          )}
          {id === "backup" && (
            <>
              <p>
                Export your browser library as JSON. This includes project names, asset details, tags and
                notes.
              </p>
              <div className="prefRow">
                <span>Library metadata · JSON</span>
                <button
                  className="primary"
                  onClick={() => {
                    exportLibraryMetadata(library);
                    setExported(true);
                  }}
                >
                  <Icon name="backup" />
                  Export metadata
                </button>
              </div>
              {exported && <p aria-live="polite">Download requested. Check your browser downloads.</p>}
              <p>
                Audio files and server records are excluded. Keep separate copies of your recordings.
                SoundVault cannot restore a library from this export.
              </p>
            </>
          )}
          {id === "info" && (
            <>
              <p>
                SoundVault helps game developers and sound designers organize, audition and tag audio for
                their projects.
              </p>
              <div className="prefRow">
                Interface <b>Studio Violet</b>
              </div>
              <div className="prefRow">
                Supported formats <b>WAV and MP3</b>
              </div>
              <div className="prefRow">
                Server Library <b>{apiEnabled ? "API configured" : "Browser only"}</b>
              </div>
              <p>Created by David Teo</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
