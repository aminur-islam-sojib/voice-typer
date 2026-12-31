import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";

function App() {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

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
      <p>Click Start, speak into your mic, then click Stop.</p>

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
          <strong>Transcript:</strong>
          <p style={{ marginTop: "0.5rem" }}>{text}</p>
        </div>
      )}
    </main>
  );
}

export default App;