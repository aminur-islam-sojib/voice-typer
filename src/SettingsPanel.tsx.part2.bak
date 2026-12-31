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

type Tab = "appearance" | "shortcuts" | "language";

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
    colors: ["#4285F4", "#EA4335", "#FBBC05", "#34A853", "#8AB4F8"],
  },
  {
    id: "minimal",
    label: "Minimal White",
    colors: ["#d1d5db", "#f3f4f6", "#ffffff", "#f3f4f6", "#d1d5db"],
  },
  {
    id: "aurora",
    label: "Aurora Glow",
    colors: ["#38bdf8", "#818cf8", "#c084fc", "#f472b6", "#2dd4bf"],
  },
];

export function SettingsPanel() {
  const [tab, setTab] = useState<Tab>("appearance");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hotwords, setHotwords] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [copiedCmd, setCopiedCmd] = useState("");

  useEffect(() => {
    invoke<AppSettings>("get_settings")
      .then((s) => setSettings({ ...DEFAULT_SETTINGS, ...s }))
      .catch(() => {});
    invoke<string>("get_hotwords_text")
      .then((t) => setHotwords(t))
      .catch(() => {});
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

  const copyText = (value: string, id: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedCmd(id);
    window.setTimeout(() => setCopiedCmd(""), 1400);
  };

  return (
    <div className="vt-shell">
      <aside className="vt-sidebar">
        <div className="vt-brand">
          <div className="vt-brand-icon" aria-hidden="true">
            <span style={{ height: 10, background: "#4285F4" }} />
            <span style={{ height: 16, background: "#EA4335" }} />
            <span style={{ height: 20, background: "#FBBC05" }} />
            <span style={{ height: 14, background: "#34A853" }} />
          </div>
          <div>
            <div className="vt-brand-title">Voice Typer</div>
            <div className="vt-brand-sub">Offline EN / বাংলা</div>
          </div>
        </div>

        <nav className="vt-nav">
          <button
            className={`vt-nav-btn ${tab === "appearance" ? "active" : ""}`}
            onClick={() => setTab("appearance")}
          >
            Pill &amp; Appearance
          </button>
          <button
            className={`vt-nav-btn ${tab === "shortcuts" ? "active" : ""}`}
            onClick={() => setTab("shortcuts")}
          >
            Shortcuts &amp; Behavior
          </button>
          <button
            className={`vt-nav-btn ${tab === "language" ? "active" : ""}`}
            onClick={() => setTab("language")}
          >
            Language &amp; Words
          </button>
        </nav>

        <div className="vt-sidebar-foot">
          <div>
            <span className="vt-dot" />
            Running locally on CPU
          </div>
          <div style={{ marginTop: 4 }}>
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
            </h1>
            <p>
              {tab === "appearance" &&
                "Choose where the floating recording pill sits and how its wave bars look."}
              {tab === "shortcuts" &&
                "Control how you start, switch languages, stop, and paste text."}
              {tab === "language" &&
                "Set your default dictation mode and boost accuracy for custom names."}
            </p>
          </div>
          {savedMsg && <span className="vt-save-pill">{savedMsg}</span>}
        </header>

        {tab === "appearance" && (
          <>
            <section className="vt-card">
              <div className="vt-card-head">
                <div>
                  <div className="vt-card-title">Floating Pill Position</div>
                  <div className="vt-card-desc">
                    Pick one of 6 spots on your screen. Changes apply immediately.
                  </div>
                </div>
                <button className="vt-btn vt-btn-primary" onClick={previewPill}>
                  Test Pill
                </button>
              </div>

              <div className="vt-screen-grid">
                {POSITIONS.map((p) => (
                  <button
                    key={p.id}
                    className={`vt-pos-btn ${
                      settings.pill_position === p.id ? "active" : ""
                    }`}
                    onClick={() => {
                      update({ pill_position: p.id });
                      invoke("preview_overlay", { position: p.id }).catch(() => {});
                    }}
                  >
                    <span className="vt-pos-pill" />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="vt-card">
              <div className="vt-card-head">
                <div>
                  <div className="vt-card-title">Wave Theme</div>
                  <div className="vt-card-desc">
                    Style preset saved to settings.json for the floating pill.
                  </div>
                </div>
              </div>
              <div className="vt-theme-grid">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    className={`vt-theme-btn ${
                      settings.wave_theme === t.id ? "active" : ""
                    }`}
                    onClick={() => update({ wave_theme: t.id })}
                  >
                    <div className="vt-mini-waves">
                      {t.colors.map((c, idx) => (
                        <span
                          key={idx}
                          style={{
                            height: [8, 14, 18, 13, 9][idx],
                            background: c,
                          }}
                        />
                      ))}
                    </div>
                    <span>{t.label}</span>
                  </button>
                ))}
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
                  {copiedCmd === "f9" ? "Copied" : "Copy"}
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
                  {copiedCmd === "f10" ? "Copied" : "Copy"}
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
      </main>
    </div>
  );
}
