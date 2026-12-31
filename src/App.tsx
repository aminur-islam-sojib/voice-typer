import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "./App.css";

function OverlayPill() {
  const [status, setStatus] = useState<"recording" | "processing" | "done">(
    "recording"
  );

  useEffect(() => {
    document.documentElement.classList.add("overlay-mode");
    document.body.classList.add("overlay-mode");

    const unlisten = listen<string>("hotkey-status", (event) => {
      if (
        event.payload === "recording" ||
        event.payload === "processing" ||
        event.payload === "done"
      ) {
        setStatus(event.payload);
      }
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  const label =
    status === "recording"
      ? "Listening..."
      : status === "processing"
      ? "Transcribing..."
      : "Pasted ✓";

  return (
    <div className="pill-wrapper">
      <div className={`pill pill-${status}`}>
        <span className="pill-dot" />
        <span className="pill-text">{label}</span>
      </div>
    </div>
  );
}

function MainApp() {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const unlistenStatus = listen<string>("hotkey-status", (event) => {
      if (event.payload === "recording") {
        setRecording(true);
        setProcessing(false);
      } else if (event.payload === "processing") {
        setRecording(false);
        setProcessing(true);
      } else if (event.payload === "done") {
        setRecording(false);
        setProcessing(false);
      }
    });

    const unlistenText = listen<string>("transcript-done", (event) => {
      if (event.payload) setText(event.payload);
    });

    return () => {
      unlistenStatus.then((fn) => fn());
      unlistenText.then((fn) => fn());
    };
  }, []);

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

  return (
    <main className="container">
      <h1>Voice Typer (English)</h1>
      <p>Press your hotkey anywhere, or click below to test.</p>

      <button
        onClick={toggleRecording}
        disabled={processing}
        style={{
          marginTop: "1rem",
          padding: "0.75rem 1.5rem",
          fontSize: "1rem",
          cursor: processing ? "wait" : "pointer",
        }}
      >
        {recording
          ? "⏹ Stop & Transcribe"
          : processing
          ? "Transcribing..."
          : "🎤 Start Recording"}
      </button>

      {error && (
        <p style={{ color: "#ff6b6b", marginTop: "1rem" }}>{error}</p>
      )}

      {text && (
        <div
          style={{
            marginTop: "1.5rem",
            padding: "1rem",
            borderRadius: "8px",
            background: "rgba(255,255,255,0.08)",
            textAlign: "left",
          }}
        >
          <strong>Last Transcript:</strong>
          <p style={{ marginTop: "0.5rem" }}>{text}</p>
        </div>
      )}
    </main>
  );
}

export default function App() {
  const isOverlay =
    new URLSearchParams(window.location.search).get("overlay") === "1";
  return isOverlay ? <OverlayPill /> : <MainApp />;
}
