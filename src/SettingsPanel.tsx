import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./SettingsPanel.css";

export interface AppSettings {
  pill_position: string;
  wave_theme: string;
  enter_to_stop: boolean;
  live_preview: boolean;
  default_lang: string;
  restore_clipboard: boolean;
}

interface SystemHealth {
  en_model: boolean;
  bn_model: boolean;
  vad_model: boolean;
  lid_model: boolean;
  wl_clipboard: boolean;
  ydotool: boolean;
}

interface HistoryEntry {
  text: string;
  lang: string;
  timestamp: string;
}

type Tab = "appearance" | "shortcuts" | "language" | "history" | "system";

const DEFAULT_SETTINGS: AppSettings = {
  pill_position: "bottom-center",
  wave_theme: "google",
  enter_to_stop: true,
  live_preview: true,
  default_lang: "en",
  restore_clipboard: true,
};

const POSITIONS = [
  { id: "top-left", label: "Top Left" },
  { id: "top-center", label: "Top Center" },
  { id: "top-right", label: "Top Right" },
  { id: "bottom-left", label: "Bottom Left" },
  { id: "bottom-center", label: "Bottom Center" },
  { id: "bottom-right", label: "Bottom Right" },
];

const THEMES = [
  {
    id: "google",
    label: "Google Colors",
    colors: ["#4285F4", "#60A5FA", "#EA4335", "#FBBC05", "#34A853", "#34D399"],
    heights: [10, 16, 26, 20, 15, 9],
  },
  {
    id: "minimal",
    label: "Minimal White",
    colors: ["#d1d5db", "#e5e7eb", "#ffffff", "#f3f4f6", "#e5e7eb", "#cbd5e1"],
    heights: [10, 16, 26, 20, 15, 9],
  },
  {
    id: "aurora",
    label: "Aurora Glow",
    colors: ["#38bdf8", "#60a5fa", "#818cf8", "#a855f7", "#c084fc", "#ec4899"],
    heights: [10, 16, 26, 20, 15, 9],
  },
];

function CheckBadge() {
  return (
    <span className="vt-check" aria-hidden="true">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    </span>
  );
}

export function SettingsPanel() {
  const [tab, setTab] = useState<Tab>("appearance");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hotwords, setHotwords] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [copiedId, setCopiedId] = useState("");

  const [mics, setMics] = useState<string[]>([]);
  const [selectedMic, setSelectedMic] = useState("");
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [downloadingKey, setDownloadingKey] = useState("");
  const [downloadErr, setDownloadErr] = useState("");

  const loadDiagnostics = () => {
    invoke<SystemHealth>("get_system_health")
      .then((h) => setHealth(h))
      .catch(() => {});
    invoke<string[]>("list_microphones")
      .then((list) => setMics(list))
      .catch(() => {});
    invoke<string>("get_selected_mic")
      .then((m) => setSelectedMic(m))
      .catch(() => {});
  };

  const loadHistory = () => {
    invoke<HistoryEntry[]>("get_history")
      .then((items) => setHistory(items))
      .catch(() => {});
  };

  useEffect(() => {
    invoke<AppSettings>("get_settings")
      .then((s) => setSettings({ ...DEFAULT_SETTINGS, ...s }))
      .catch(() => {});
    invoke<string>("get_hotwords_text")
      .then((t) => setHotwords(t))
      .catch(() => {});
    loadDiagnostics();
    loadHistory();
  }, []);

  const flashSaved = (msg = "Saved") => {
    setSavedMsg(msg);
    window.setTimeout(() => setSavedMsg(""), 1400);
  };

  const update = (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    invoke("save_settings", { settings: next })
      .then(() => flashSaved("Saved"))
      .catch(() => flashSaved("Save failed"));
  };

  const previewPill = () => {
    invoke("preview_overlay", { position: settings.pill_position }).catch(() => {});
  };

  const saveHotwords = () => {
    invoke("save_hotwords_text", { text: hotwords })
      .then(() => flashSaved("Custom words saved"))
      .catch(() => flashSaved("Save failed"));
  };

  const changeMic = (name: string) => {
    setSelectedMic(name);
    invoke("save_selected_mic", { name })
      .then(() => flashSaved("Microphone saved"))
      .catch(() => flashSaved("Save failed"));
  };

  const clearHistory = () => {
    invoke("clear_history")
      .then(() => {
        setHistory([]);
        flashSaved("History cleared");
      })
      .catch(() => flashSaved("Failed"));
  };

  const copyText = (value: string, id: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(""), 1400);
  };

  const handleDownload = (key: string) => {
    setDownloadErr("");
    setDownloadingKey(key);
    invoke<string>("download_model", { key })
      .then(() => {
        flashSaved("Model downloaded");
        loadDiagnostics();
      })
      .catch((err) => {
        setDownloadErr(String(err));
      })
      .finally(() => setDownloadingKey(""));
  };

  const healthRows: { label: string; ok: boolean; dlKey?: string; size?: string }[] = health
    ? [
        { label: "English model (en-ru-uk.tzf)", ok: health.en_model, dlKey: "en", size: "33 MB" },
        { label: "Bangla model (bn.tzf)", ok: health.bn_model, dlKey: "bn", size: "36 MB" },
        { label: "Silero VAD (silero_vad.onnx)", ok: health.vad_model, dlKey: "vad", size: "2 MB" },
        { label: "TinyLID (tinylid.bin)", ok: health.lid_model, dlKey: "lid", size: "4 MB" },
        { label: "wl-clipboard (wl-copy / wl-paste)", ok: health.wl_clipboard },
        { label: "ydotool (Wayland Ctrl+V)", ok: health.ydotool },
      ]
    : [];

  return (
    <div className="vt-shell">
      <div className="vt-arc-top" aria-hidden="true" />
      <div className="vt-orb-top" aria-hidden="true" />
      <div className="vt-arc-bottom" aria-hidden="true" />

      <aside className="vt-sidebar">
        <div className="vt-brand">
          <div className="vt-brand-orb" aria-hidden="true" />
          <div>
            <div className="vt-brand-title">Voice Typer</div>
            <div className="vt-brand-sub">
              <span className="vt-dot" />
              <span>Offline · EN / বাংলা</span>
            </div>
          </div>
        </div>

        <nav className="vt-nav">
          <button
            className={`vt-nav-btn ${tab === "appearance" ? "active" : ""}`}
            onClick={() => setTab("appearance")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="12" y1="3" x2="12" y2="21" />
            </svg>
            <span>Pill &amp; Appearance</span>
          </button>

          <button
            className={`vt-nav-btn ${tab === "shortcuts" ? "active" : ""}`}
            onClick={() => setTab("shortcuts")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <line x1="6" y1="9" x2="6.01" y2="9" />
              <line x1="10" y1="9" x2="10.01" y2="9" />
              <line x1="14" y1="9" x2="14.01" y2="9" />
              <line x1="18" y1="9" x2="18.01" y2="9" />
              <line x1="7" y1="14" x2="17" y2="14" />
            </svg>
            <span>Shortcuts &amp; Behavior</span>
          </button>

          <button
            className={`vt-nav-btn ${tab === "language" ? "active" : ""}`}
            onClick={() => setTab("language")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <path d="M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
            </svg>
            <span>Language &amp; Words</span>
          </button>

          <button
            className={`vt-nav-btn ${tab === "history" ? "active" : ""}`}
            onClick={() => {
              setTab("history");
              loadHistory();
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15 15" />
            </svg>
            <span>History</span>
          </button>

          <button
            className={`vt-nav-btn ${tab === "system" ? "active" : ""}`}
            onClick={() => {
              setTab("system");
              loadDiagnostics();
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
              <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
              <line x1="12" y1="18" x2="12" y2="22" />
            </svg>
            <span>Audio &amp; System</span>
          </button>
        </nav>

        <div className="vt-sidebar-foot">
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#e8edff", fontWeight: 500 }}>
            <span className="vt-dot" />
            <span>Running locally on CPU</span>
          </div>
          <div style={{ marginTop: 6 }}>
            Closing this window keeps Voice Typer active in your system tray.
          </div>
        </div>
      </aside>

      <main className="vt-main">
        <header className="vt-header">
          <div>
            <h1>
              {tab === "appearance" && "Pill & Appearance"}
              {tab === "shortcuts" && "Shortcuts & Behavior"}
              {tab === "language" && "Language & Custom Words"}
              {tab === "history" && "Recent Transcriptions"}
              {tab === "system" && "Audio & System Health"}
            </h1>
            <p>
              {tab === "appearance" &&
                "Choose where the floating recording pill sits and how its wave bars look."}
              {tab === "shortcuts" &&
                "Control how you start, switch languages, stop, and paste text."}
              {tab === "language" &&
                "Set your default dictation mode and boost accuracy for custom names."}
              {tab === "history" &&
                "Recover your latest pasted dictations anytime with one click."}
              {tab === "system" &&
                "Select your microphone and verify required models and Wayland tools."}
            </p>
          </div>
          {savedMsg && <span className="vt-save-pill">{savedMsg}</span>}
        </header>

        {tab === "appearance" && (
          <>
            <section className="vt-card">
              <div className="vt-card-head">
                <div>
                  <div className="vt-card-title-row">
                    <span className="vt-card-icon" aria-hidden="true">
                      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                    </span>
                    <div className="vt-card-title">Floating Pill Position</div>
                  </div>
                  <div className="vt-card-desc">
                    Pick one of 6 spots on your screen. Changes apply immediately.
                  </div>
                </div>
                <button className="vt-btn" onClick={previewPill}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                    <polyline points="21 3 21 9 15 9" />
                  </svg>
                  <span>Test Pill</span>
                </button>
              </div>

              <div className="vt-screen-grid">
                {POSITIONS.map((p) => {
                  const active = settings.pill_position === p.id;
                  return (
                    <button
                      key={p.id}
                      className={`vt-pos-btn ${active ? "active" : ""}`}
                      onClick={() => {
                        update({ pill_position: p.id });
                        invoke("preview_overlay", { position: p.id }).catch(() => {});
                      }}
                    >
                      {active && <CheckBadge />}
                      <span className="vt-pos-pill" />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="vt-card">
              <div className="vt-card-head">
                <div>
                  <div className="vt-card-title-row">
                    <span className="vt-card-icon" style={{ color: "#a78bfa" }} aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
                        <line x1="4" y1="10" x2="4" y2="14" />
                        <line x1="8" y1="6" x2="8" y2="18" />
                        <line x1="12" y1="3" x2="12" y2="21" />
                        <line x1="16" y1="7" x2="16" y2="17" />
                        <line x1="20" y1="10" x2="20" y2="14" />
                      </svg>
                    </span>
                    <div className="vt-card-title">Wave Theme</div>
                  </div>
                  <div className="vt-card-desc">
                    Style preset saved to settings.json for the floating pill.
                  </div>
                </div>
              </div>

              <div className="vt-theme-grid">
                {THEMES.map((t) => {
                  const active = settings.wave_theme === t.id;
                  return (
                    <button
                      key={t.id}
                      className={`vt-theme-btn ${active ? "active" : ""}`}
                      onClick={() => update({ wave_theme: t.id })}
                    >
                      {active && <CheckBadge />}
                      <div className="vt-mini-waves">
                        {t.colors.map((c, idx) => (
                          <span
                            key={idx}
                            style={{
                              height: t.heights[idx],
                              background: c,
                            }}
                          />
                        ))}
                      </div>
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {tab === "shortcuts" && (
          <>
            <section className="vt-card">
              <div className="vt-row">
                <div>
                  <div className="vt-card-title">Start / Stop Dictation</div>
                  <div className="vt-card-desc">
                    Toggle recording from any app and paste directly at your cursor.
                  </div>
                </div>
                <span className="vt-kbd">F9</span>
              </div>
              <div className="vt-cmd">
                <span>touch /tmp/voice-typer.toggle</span>
                <button
                  className="vt-btn"
                  onClick={() => copyText("touch /tmp/voice-typer.toggle", "f9")}
                >
                  {copiedId === "f9" ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="vt-row" style={{ marginTop: 14 }}>
                <div>
                  <div className="vt-card-title">Switch Language (EN ↔ বাংলা)</div>
                  <div className="vt-card-desc">
                    Flip between English and Bangla anytime, even mid-recording.
                  </div>
                </div>
                <span className="vt-kbd">F10</span>
              </div>
              <div className="vt-cmd">
                <span>touch /tmp/voice-typer.lang</span>
                <button
                  className="vt-btn"
                  onClick={() => copyText("touch /tmp/voice-typer.lang", "f10")}
                >
                  {copiedId === "f10" ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="vt-row" style={{ marginTop: 14 }}>
                <div>
                  <div className="vt-card-title">Stop &amp; Paste from Pill</div>
                  <div className="vt-card-desc">
                    Finish speaking and paste immediately when the pill is focused.
                  </div>
                </div>
                <span className="vt-kbd">Enter</span>
              </div>
            </section>

            <section className="vt-card">
              <div className="vt-row">
                <div>
                  <div className="vt-card-title">Live preview inside pill</div>
                  <div className="vt-card-desc">
                    Stream partial words while speaking while keeping one clean final paste.
                  </div>
                </div>
                <button
                  aria-label="Toggle live preview"
                  className={`vt-switch ${settings.live_preview ? "on" : ""}`}
                  onClick={() => update({ live_preview: !settings.live_preview })}
                />
              </div>

              <div className="vt-row">
                <div>
                  <div className="vt-card-title">Stop &amp; paste with Enter</div>
                  <div className="vt-card-desc">
                    Save preference for Enter-key finish inside the floating pill.
                  </div>
                </div>
                <button
                  aria-label="Toggle enter to stop"
                  className={`vt-switch ${settings.enter_to_stop ? "on" : ""}`}
                  onClick={() => update({ enter_to_stop: !settings.enter_to_stop })}
                />
              </div>

              <div className="vt-row">
                <div>
                  <div className="vt-card-title">Restore previous clipboard</div>
                  <div className="vt-card-desc">
                    Put back whatever you had copied before dictation finished.
                  </div>
                </div>
                <button
                  aria-label="Toggle restore clipboard"
                  className={`vt-switch ${settings.restore_clipboard ? "on" : ""}`}
                  onClick={() =>
                    update({ restore_clipboard: !settings.restore_clipboard })
                  }
                />
              </div>
            </section>
          </>
        )}

        {tab === "language" && (
          <>
            <section className="vt-card">
              <div className="vt-row">
                <div>
                  <div className="vt-card-title">Default Dictation Mode</div>
                  <div className="vt-card-desc">
                    Used when Voice Typer launches. Switch live anytime with F10.
                  </div>
                </div>
                <div className="vt-seg">
                  {[
                    { id: "en", label: "EN" },
                    { id: "bn", label: "BN" },
                    { id: "auto", label: "Auto" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      className={settings.default_lang === m.id ? "active" : ""}
                      onClick={() => update({ default_lang: m.id })}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="vt-card">
              <div className="vt-card-head">
                <div>
                  <div className="vt-card-title">Custom Words (Hotwords)</div>
                  <div className="vt-card-desc">
                    One phrase per line (saved to models/hotwords.txt). Helps TinyASR spell
                    names, brands, and technical terms accurately.
                  </div>
                </div>
                <button className="vt-btn vt-btn-primary" onClick={saveHotwords}>
                  Save Words
                </button>
              </div>
              <textarea
                className="vt-textarea"
                value={hotwords}
                onChange={(e) => setHotwords(e.target.value)}
                placeholder={"Tauri\nTinyASR\nTypeScript\nNext.js\nDhaka"}
              />
            </section>
          </>
        )}

        {tab === "history" && (
          <section className="vt-card">
            <div className="vt-card-head">
              <div>
                <div className="vt-card-title">Saved Locally (last 20)</div>
                <div className="vt-card-desc">
                  Stored only in models/history.json — never leaves your PC.
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="vt-btn" onClick={loadHistory}>
                  Refresh
                </button>
                {history.length > 0 && (
                  <button className="vt-btn" onClick={clearHistory}>
                    Clear All
                  </button>
                )}
              </div>
            </div>

            {history.length === 0 ? (
              <div className="vt-empty">
                No transcriptions logged yet. Wire{" "}
                <code>vt_push_history(&amp;text, &amp;lang)</code> right after pasting in{" "}
                <code>lib.rs</code> to fill this list automatically.
              </div>
            ) : (
              <div className="vt-history-list">
                {history.map((item, idx) => (
                  <div className="vt-history-item" key={`${item.timestamp}-${idx}`}>
                    <div className="vt-history-meta">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="vt-badge">{item.lang}</span>
                        <span className="vt-history-time">{item.timestamp}</span>
                      </div>
                      <button
                        className="vt-btn"
                        onClick={() => copyText(item.text, `hist-${idx}`)}
                      >
                        {copiedId === `hist-${idx}` ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <div className="vt-history-text">{item.text}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "system" && (
          <>
            <section className="vt-card">
              <div className="vt-card-head">
                <div>
                  <div className="vt-card-title">Input Microphone</div>
                  <div className="vt-card-desc">
                    Detected live via cpal. Saved to models/mic.txt.
                  </div>
                </div>
                <button className="vt-btn" onClick={loadDiagnostics}>
                  Refresh
                </button>
              </div>
              <select
                className="vt-select"
                value={selectedMic}
                onChange={(e) => changeMic(e.target.value)}
              >
                <option value="">System Default Microphone</option>
                {mics.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </section>

            <section className="vt-card">
              <div className="vt-card-head">
                <div>
                  <div className="vt-card-title">System Health</div>
                  <div className="vt-card-desc">
                    Quick check for local models and Wayland clipboard/paste tools.
                  </div>
                </div>
              </div>
              <div className="vt-health-grid">
                {healthRows.map((row) => (
                  <div className="vt-health-item" key={row.label}>
                    <span>{row.label}</span>
                    {!row.ok && row.dlKey ? (
                      <button
                        className="vt-btn vt-btn-primary"
                        style={{ padding: "5px 12px", fontSize: 12 }}
                        disabled={downloadingKey !== ""}
                        onClick={() => handleDownload(row.dlKey!)}
                      >
                        {downloadingKey === row.dlKey
                          ? "Downloading..."
                          : `Download (${row.size})`}
                      </button>
                    ) : (
                      <span className={`vt-status ${row.ok ? "ok" : "miss"}`}>
                        <span className="vt-status-dot" />
                        {row.ok ? "Ready" : "Missing"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {downloadErr && (
                <div style={{ marginTop: 12, fontSize: 12.5, color: "#fca5a5" }}>
                  {downloadErr}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
