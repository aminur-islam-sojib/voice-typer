import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "./App.css";

type Mode = "auto" | "en" | "bn";
type PillStatus = "recording" | "processing" | "done" | "lang-flash";

function normalizeMode(v: string): Mode {
  if (v === "bn") return "bn";
  if (v === "en") return "en";
  return "auto";
}

function OverlayPill() {
  /* enter-to-stop */
  useEffect(() => {
    let stopped = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.repeat && !e.isComposing && !stopped) {
        e.preventDefault();
        e.stopPropagation();
        stopped = true;
        invoke("toggle_from_overlay").catch(() => {});
        // Reset guard shortly after so the next recording session works cleanly
        window.setTimeout(() => {
          stopped = false;
        }, 800);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const [status, setStatus] = useState<PillStatus>("recording");
  const [mode, setMode] = useState<Mode>("en");
  const [preview, setPreview] = useState("");
  const [level, setLevel] = useState(0);

  useEffect(() => {
    document.documentElement.classList.add("overlay-mode");
    document.body.classList.add("overlay-mode");

    const syncLang = () =>
      invoke<string>("get_language")
        .then((l) => setMode(normalizeMode(l)))
        .catch(() => {});

    syncLang();

    const unlistenStatus = listen<string>("hotkey-status", (event) => {
      const p = event.payload;
      if (p === "recording" || p === "processing" || p === "done" || p === "lang-flash") {
        setStatus(p);
        if (p !== "recording") setPreview("");
        syncLang();
      }
    });

    const unlistenLang = listen<string>("lang-changed", (event) => {
      setMode(normalizeMode(event.payload));
    });

    const unlistenPreview = listen<string>("live-preview", (event) => {
      setPreview(event.payload || "");
    });

    const unlistenLevel = listen<number>("mic-level", (event) => {
      setLevel(typeof event.payload === "number" ? event.payload : 0);
    });

    return () => {
      unlistenStatus.then((fn) => fn());
      unlistenLang.then((fn) => fn());
      unlistenPreview.then((fn) => fn());
      unlistenLevel.then((fn) => fn());
    };
  }, []);

  const langText = mode === "bn" ? "BN" : mode === "auto" ? "AUTO" : "EN";

  return (
    <div className="pill-wrapper">
      <div className={`wave-pill pill-${status}`} style={{ maxWidth: "410px" }}>
        {status === "recording" ? (
          <div className="g-wave" aria-hidden="true">
            {[0.55, 0.9, 1.2, 0.85, 0.6].map((mult, i) => {
              const h = Math.round(5 + Math.min(1, level * mult) * 16);
              const o = (0.58 + Math.min(1, level * mult) * 0.42).toFixed(2);
              return (
                <span
                  key={i}
                  className="g-bar"
                  style={{ height: `${h}px`, opacity: o }}
                />
              );
            })}
          </div>
        ) : (
          <span className="pill-status-icon" />
        )}

        <span
          className="pill-text"
          style={{
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            maxWidth: "290px",
          }}
        >
          {status === "recording"
            ? preview || "Listening"
            : status === "processing"
            ? "Transcribing…"
            : status === "lang-flash"
            ? `Switched to ${langText}`
            : "Pasted ✓"}
        </span>

        {status !== "lang-flash" && (
          <span className={`pill-lang-badge ${mode === "bn" ? "is-bn" : ""}`}>
            {langText}
          </span>
        )}

        {(status === "recording" || status === "processing") && (
          <span className="g-glow-strip" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

function MainApp() {
  const [mode, setMode] = useState<Mode>("en");
  const [hotwords, setHotwords] = useState("");
  const [livePreview, setLivePreview] = useState(true);
  const [savedMsg, setSavedMsg] = useState("");
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    invoke<string>("get_language")
      .then((l) => setMode(normalizeMode(l)))
      .catch(() => {});

    invoke<string>("get_hotwords")
      .then((hw) => setHotwords(hw))
      .catch(() => {});

    invoke<boolean>("get_live_preview")
      .then((v) => setLivePreview(v))
      .catch(() => {});

    const unlistenStatus = listen<string>("hotkey-status", (event) => {
      if (event.payload === "recording") {
        setRecording(true);
        setProcessing(false);
      } else if (event.payload === "processing") {
        setRecording(false);
        setProcessing(true);
      } else if (event.payload === "done" || event.payload === "lang-flash") {
        setRecording(false);
        setProcessing(false);
      }
    });

    const unlistenText = listen<string>("transcript-done", (event) => {
      if (event.payload) setText(event.payload);
    });

    const unlistenLang = listen<string>("lang-changed", (event) => {
      setMode(normalizeMode(event.payload));
    });

    return () => {
      unlistenStatus.then((fn) => fn());
      unlistenText.then((fn) => fn());
      unlistenLang.then((fn) => fn());
    };
  }, []);

  async function switchMode(next: Mode) {
    setError("");
    try {
      const updated = await invoke<string>("set_language", { lang: next });
      setMode(normalizeMode(updated));
    } catch (err) {
      setError(String(err));
    }
  }

  async function togglePreview(next: boolean) {
    setError("");
    try {
      const saved = await invoke<boolean>("set_live_preview", { enabled: next });
      setLivePreview(saved);
    } catch (err) {
      setError(String(err));
    }
  }

  async function saveHotwords() {
    setError("");
    setSavedMsg("");
    try {
      const count = await invoke<number>("set_hotwords", { raw: hotwords });
      setSavedMsg(`Saved ${count} word${count === 1 ? "" : "s"} ✓`);
      setTimeout(() => setSavedMsg(""), 2000);
    } catch (err) {
      setError(String(err));
    }
  }

  async function toggleRecording() {
    setError("");
    try {
      if (!recording) {
        await invoke("start_recording");
        setRecording(true);
      } else {
        setRecording(false);
        setProcessing(true);
        const result = await invoke<string>("stop_recording");
        setText(result || "(No speech detected)");
        setProcessing(false);
      }
    } catch (err) {
      setRecording(false);
      setProcessing(false);
      setError(String(err));
    }
  }

  const activeBtnStyle = {
    background: "#3b82f6",
    color: "#ffffff",
    border: "1px solid #3b82f6",
  };

  const modeLabel = mode === "bn" ? "BN" : mode === "en" ? "EN" : "AUTO";

  return (
    <main className="container">
      <h1>Voice Typer</h1>
      <p>100% offline speech-to-text for English &amp; বাংলা</p>

      <div style={{ display: "inline-flex", gap: "0.5rem", marginTop: "0.75rem" }}>
        <button
          onClick={() => switchMode("auto")}
          disabled={recording || processing}
          style={{ padding: "0.45rem 1.1rem", cursor: "pointer", ...(mode === "auto" ? activeBtnStyle : {}) }}
        >
          Auto
        </button>
        <button
          onClick={() => switchMode("en")}
          disabled={recording || processing}
          style={{ padding: "0.45rem 1.1rem", cursor: "pointer", ...(mode === "en" ? activeBtnStyle : {}) }}
        >
          EN
        </button>
        <button
          onClick={() => switchMode("bn")}
          disabled={recording || processing}
          style={{ padding: "0.45rem 1.1rem", cursor: "pointer", ...(mode === "bn" ? activeBtnStyle : {}) }}
        >
          বাংলা
        </button>
      </div>

      <div style={{ marginTop: "1rem" }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontSize: "0.9rem", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={livePreview}
            onChange={(e) => togglePreview(e.target.checked)}
          />
          Show live preview words inside floating pill
        </label>
      </div>

      <div style={{ marginTop: "1rem" }}>
        <button
          onClick={toggleRecording}
          disabled={processing}
          style={{ padding: "0.75rem 1.5rem", fontSize: "1rem", cursor: processing ? "wait" : "pointer" }}
        >
          {recording
            ? `⏹ Stop & Transcribe (${modeLabel})`
            : processing
            ? "Transcribing..."
            : `🎤 Start Recording (${modeLabel})`}
        </button>
      </div>

      <div
        style={{
          marginTop: "1.25rem",
          padding: "0.85rem 1rem",
          borderRadius: "8px",
          background: "rgba(255,255,255,0.06)",
          textAlign: "left",
        }}
      >
        <label style={{ display: "block", fontSize: "0.85rem", marginBottom: "0.4rem" }}>
          <strong>Custom Words</strong> (comma-separated, improves spelling):
        </label>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <input
            type="text"
            value={hotwords}
            onChange={(e) => setHotwords(e.target.value)}
            placeholder="Sojib Ahmed, Softvence, Next.js, TypeScript"
            style={{ flex: 1, padding: "0.45rem 0.65rem" }}
          />
          <button onClick={saveHotwords} style={{ padding: "0.45rem 0.9rem", cursor: "pointer" }}>
            Save
          </button>
        </div>
        {savedMsg && (
          <p style={{ color: "#52c41a", fontSize: "0.8rem", marginTop: "0.35rem" }}>{savedMsg}</p>
        )}
      </div>

      {error && <p style={{ color: "#ff6b6b", marginTop: "1rem" }}>{error}</p>}

      {text && (
        <div
          style={{
            marginTop: "1.25rem",
            padding: "1rem",
            borderRadius: "8px",
            background: "rgba(255,255,255,0.08)",
            textAlign: "left",
          }}
        >
          <strong>Last Transcript:</strong>
          <p style={{ marginTop: "0.5rem", fontSize: "1.05rem" }}>{text}</p>
        </div>
      )}
    </main>
  );
}

export default function App() {
  const isOverlay = new URLSearchParams(window.location.search).get("overlay") === "1";
  return isOverlay ? <OverlayPill /> : <MainApp />;
}
