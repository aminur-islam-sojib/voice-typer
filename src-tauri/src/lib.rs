use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::SampleFormat;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread::{self, JoinHandle};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

const TOGGLE_FILE: &str = "/tmp/voice-typer.toggle";
const LANG_TOGGLE_FILE: &str = "/tmp/voice-typer.lang";
const HOTWORDS_FILE: &str = "../models/hotwords.txt";

struct RecordingHandle {
    stop: Arc<AtomicBool>,
    worker: JoinHandle<Result<String, String>>,
}

struct AppState {
    en_model: Arc<tinyasr::Models>,
    bn_model: Arc<tinyasr::Models>,
    lid: Arc<Mutex<tinyasr::lid::Model>>,
    active_lang: Arc<Mutex<String>>, // "auto", "en", or "bn"
    hotwords: Mutex<Vec<String>>,
    recording: Mutex<Option<RecordingHandle>>,
}

fn parse_hotwords(raw: &str) -> Vec<String> {
    raw.split([',', '\n'])
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

fn load_hotwords() -> Vec<String> {
    std::fs::read_to_string(HOTWORDS_FILE)
        .map(|s| parse_hotwords(&s))
        .unwrap_or_default()
}

/// Convert interleaved multi-channel audio at `src_rate` to mono 16 kHz f32.
fn to_mono_16k(input: &[f32], channels: usize, src_rate: u32) -> Vec<f32> {
    if input.is_empty() || channels == 0 {
        return Vec::new();
    }
    let mono: Vec<f32> = input
        .chunks(channels)
        .map(|frame| frame.iter().sum::<f32>() / channels as f32)
        .collect();

    let dst_rate = tinyasr::SAMPLE_RATE;
    if src_rate == dst_rate {
        return mono;
    }

    let ratio = src_rate as f64 / dst_rate as f64;
    let out_len = (mono.len() as f64 / ratio) as usize;
    let mut out = Vec::with_capacity(out_len);
    for i in 0..out_len {
        let pos = i as f64 * ratio;
        let idx = pos as usize;
        let frac = (pos - idx as f64) as f32;
        let s0 = mono.get(idx).copied().unwrap_or(0.0);
        let s1 = mono.get(idx + 1).copied().unwrap_or(s0);
        out.push(s0 + (s1 - s0) * frac);
    }
    out
}

fn append_words(out: &mut String, words: &[tinyasr::Word]) {
    for w in words {
        if !out.is_empty() && !w.join {
            out.push(' ');
        }
        out.push_str(&w.text);
    }
}

fn wl_copy(bytes: &[u8]) -> Result<(), String> {
    let mut child = Command::new("wl-copy")
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|e| format!("wl-copy failed to start: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(bytes)
            .map_err(|e| format!("wl-copy write failed: {e}"))?;
    }
    let status = child
        .wait()
        .map_err(|e| format!("wl-copy wait failed: {e}"))?;
    if !status.success() {
        return Err("wl-copy exited with error".into());
    }
    Ok(())
}

/// Save clipboard -> copy transcript (UTF-8 for English & Bangla) -> send Ctrl+V via ydotool -> restore clipboard.
fn inject_text(text: &str) -> Result<(), String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Ok(());
    }

    let prev_clipboard = Command::new("wl-paste")
        .arg("--no-newline")
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| o.stdout);

    wl_copy(trimmed.as_bytes())?;
    thread::sleep(Duration::from_millis(80));

    // Linux keycodes: 29 = LeftCtrl, 47 = V
    let status = Command::new("ydotool")
        .args(["key", "29:1", "47:1", "47:0", "29:0"])
        .status()
        .map_err(|e| format!("ydotool failed: {e}"))?;
    if !status.success() {
        return Err("ydotool exited with error (is ydotoold running?)".into());
    }

    if let Some(prev) = prev_clipboard {
        thread::sleep(Duration::from_millis(350));
        let _ = wl_copy(&prev);
    }

    Ok(())
}

fn begin_recording(state: &AppState) -> Result<(), String> {
    let mut guard = state.recording.lock().map_err(|_| "State lock failed")?;
    if guard.is_some() {
        return Ok(());
    }

    let active_lang = state.active_lang.clone();
    let hotwords = state
        .hotwords
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();
    let en_model = state.en_model.clone();
    let bn_model = state.bn_model.clone();
    let lid = state.lid.clone();

    let stop = Arc::new(AtomicBool::new(false));
    let stop_flag = stop.clone();

    let worker = thread::spawn(move || -> Result<String, String> {
        let host = cpal::default_host();
        let device = host
            .default_input_device()
            .ok_or("No microphone found")?;
        let config = device
            .default_input_config()
            .map_err(|e| format!("Mic config error: {e}"))?;

        let channels = config.channels() as usize;
        let sample_rate = config.sample_rate().0;
        let raw_samples = Arc::new(Mutex::new(Vec::<f32>::new()));
        let buf_ref = raw_samples.clone();
        let err_fn = |err| eprintln!("Audio input error: {err}");

        let stream = match config.sample_format() {
            SampleFormat::F32 => device.build_input_stream(
                &config.into(),
                move |data: &[f32], _| {
                    if let Ok(mut b) = buf_ref.lock() {
                        b.extend_from_slice(data);
                    }
                },
                err_fn,
                None,
            ),
            SampleFormat::I16 => device.build_input_stream(
                &config.into(),
                move |data: &[i16], _| {
                    if let Ok(mut b) = buf_ref.lock() {
                        b.extend(data.iter().map(|&s| s as f32 / i16::MAX as f32));
                    }
                },
                err_fn,
                None,
            ),
            other => return Err(format!("Unsupported mic format: {other:?}")),
        }
        .map_err(|e| format!("Failed to open mic stream: {e}"))?;

        stream.play().map_err(|e| format!("Stream play error: {e}"))?;

        while !stop_flag.load(Ordering::Relaxed) {
            thread::sleep(Duration::from_millis(25));
        }
        drop(stream);

        let captured = raw_samples
            .lock()
            .map_err(|_| "Audio buffer lock failed")?
            .clone();
        let audio_16k = to_mono_16k(&captured, channels, sample_rate);

        let audio_secs = audio_16k.len() as f32 / tinyasr::SAMPLE_RATE as f32;
        let t_start = std::time::Instant::now();

        // Read the latest selected language AFTER speaking finishes (so F10 works even mid-recording!)
        let mode = active_lang
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| "en".to_string());

        // Pick language automatically using only the first 8 seconds of audio
        let detected_lang = if mode == "auto" {
            let lid_len = audio_16k.len().min(tinyasr::SAMPLE_RATE as usize * 8);
            let candidates = ["en", "bn"];
            let result = lid
                .lock()
                .ok()
                .and_then(|m| m.detect(&audio_16k[..lid_len], &candidates));
            match result {
                Some((code, prob)) => {
                    println!("[Voice Typer] Auto-detected: {code} ({:.0}%)", prob * 100.0);
                    if code == "bn" && prob >= 0.72 { "bn" } else { "en" }
                }
                None => {
                    println!("[Voice Typer] Auto-detect unsure, defaulting to en");
                    "en"
                }
            }
        } else if mode == "bn" {
            "bn"
        } else {
            "en"
        };

        let models = if detected_lang == "bn" {
            bn_model
        } else {
            en_model
        };

        let lid_ms = t_start.elapsed().as_millis();
        let t_asr = std::time::Instant::now();

        // Use beam = 2 when custom hotwords are active so biasing can pick them;
        // otherwise keep greedy beam = 1 for maximum speed.
        let beam = if hotwords.is_empty() { 1 } else { 4 };
        let mut tr = tinyasr::Transcription::new(&models, detected_lang, beam)
            .map_err(|e| format!("TinyASR transcription error ({detected_lang}): {e}"))?;

        if !hotwords.is_empty() {
            let refs: Vec<&str> = hotwords.iter().map(|s| s.as_str()).collect();
            tr.set_context_phrases(&refs, tinyasr::DEFAULT_CONTEXT_SCORE * 1.6);
        }

        tr.push(&audio_16k);
        tr.finish();

        let mut transcript = String::new();
        for words in tr {
            append_words(&mut transcript, &words);
        }

        let asr_ms = t_asr.elapsed().as_millis();
        println!(
            "[Voice Typer] Audio: {audio_secs:.1}s | LID: {lid_ms}ms | ASR: {asr_ms}ms (beam={beam}, hotwords={})",
            hotwords.len()
        );

        Ok(transcript.trim().to_string())
    });

    *guard = Some(RecordingHandle { stop, worker });
    Ok(())
}

fn finish_recording(state: &AppState, auto_paste: bool) -> Result<String, String> {
    let handle = state
        .recording
        .lock()
        .map_err(|_| "State lock failed")?
        .take()
        .ok_or("Not currently recording")?;

    handle.stop.store(true, Ordering::Relaxed);
    let text = handle
        .worker
        .join()
        .map_err(|_| "Recorder thread crashed".to_string())??;

    if auto_paste && !text.is_empty() {
        inject_text(&text)?;
    }

    Ok(text)
}

#[tauri::command]
fn get_language(state: State<AppState>) -> Result<String, String> {
    state
        .active_lang
        .lock()
        .map(|g| g.clone())
        .map_err(|_| "State lock failed".to_string())
}

#[tauri::command]
fn set_language(lang: String, app: AppHandle, state: State<AppState>) -> Result<String, String> {
    let normalized = match lang.as_str() {
        "bn" => "bn",
        "en" => "en",
        _ => "auto",
    }
    .to_string();
    *state.active_lang.lock().map_err(|_| "State lock failed")? = normalized.clone();
    println!("[Voice Typer] Mode switched to: {normalized}");
    let _ = app.emit("lang-changed", normalized.clone());
    Ok(normalized)
}

#[tauri::command]
fn get_hotwords(state: State<AppState>) -> Result<String, String> {
    let list = state.hotwords.lock().map_err(|_| "State lock failed")?;
    Ok(list.join(", "))
}

#[tauri::command]
fn set_hotwords(raw: String, state: State<AppState>) -> Result<usize, String> {
    let parsed = parse_hotwords(&raw);
    let _ = std::fs::write(HOTWORDS_FILE, parsed.join("\n"));
    let count = parsed.len();
    *state.hotwords.lock().map_err(|_| "State lock failed")? = parsed;
    println!("[Voice Typer] Saved {count} custom word(s)");
    Ok(count)
}

#[tauri::command]
fn start_recording(state: State<AppState>) -> Result<(), String> {
    begin_recording(&state)
}

#[tauri::command]
async fn stop_recording(state: State<'_, AppState>) -> Result<String, String> {
    let handle = state
        .recording
        .lock()
        .map_err(|_| "State lock failed")?
        .take()
        .ok_or("Not currently recording")?;

    handle.stop.store(true, Ordering::Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        handle
            .worker
            .join()
            .map_err(|_| "Recorder thread crashed".to_string())?
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

fn set_overlay_visible(app: &AppHandle, visible: bool) {
    if let Some(win) = app.get_webview_window("overlay") {
        if visible {
            let _ = win.show();
        } else {
            let _ = win.hide();
        }
    }
}

fn spawn_hotkey_watcher(app: AppHandle) {
    thread::spawn(move || {
        let path = Path::new(TOGGLE_FILE);
        let lang_path = Path::new(LANG_TOGGLE_FILE);
        loop {
            if lang_path.exists() {
                let _ = std::fs::remove_file(lang_path);
                let state = app.state::<AppState>();
                let is_rec = state.recording.lock().map(|g| g.is_some()).unwrap_or(false);
                if let Ok(mut guard) = state.active_lang.lock() {
                    let next = if guard.as_str() == "bn" { "en" } else { "bn" };
                    *guard = next.to_string();
                    println!("[Voice Typer] Quick-switched language -> {next}");
                    if !is_rec {
                        set_overlay_visible(&app, true);
                        let app_emit = app.clone();
                        let next_str = next.to_string();
                        thread::spawn(move || {
                            thread::sleep(Duration::from_millis(35));
                            let _ = app_emit.emit("lang-changed", next_str);
                            let _ = app_emit.emit("hotkey-status", "lang-flash");
                        });
                        let app_clone = app.clone();
                        let state_clone = app.clone();
                        thread::spawn(move || {
                            thread::sleep(Duration::from_millis(900));
                            let st = state_clone.state::<AppState>();
                            let now_rec = st.recording.lock().map(|g| g.is_some()).unwrap_or(false);
                            if !now_rec {
                                set_overlay_visible(&app_clone, false);
                            }
                        });
                    }
                }
            }
            if path.exists() {
                let _ = std::fs::remove_file(path);
                let state = app.state::<AppState>();
                let is_recording = state
                    .recording
                    .lock()
                    .map(|g| g.is_some())
                    .unwrap_or(false);

                if !is_recording {
                    let mode = state
                        .active_lang
                        .lock()
                        .map(|g| g.clone())
                        .unwrap_or_else(|_| "auto".to_string());
                    if let Err(e) = begin_recording(&state) {
                        eprintln!("Start error: {e}");
                    } else {
                        println!("[Voice Typer] Listening ({mode})...");
                        let _ = app.emit("lang-changed", mode);
                        let _ = app.emit("hotkey-status", "recording");
                        set_overlay_visible(&app, true);
                    }
                } else {
                    println!("[Voice Typer] Transcribing...");
                    let _ = app.emit("hotkey-status", "processing");
                    match finish_recording(&state, false) {
                        Ok(text) => {
                            let _ = app.emit("hotkey-status", "done");
                            let _ = app.emit("transcript-done", text.clone());
                            // Hide pill FIRST and give GNOME Wayland 250ms to restore cursor focus
                            set_overlay_visible(&app, false);
                            thread::sleep(Duration::from_millis(250));
                            if !text.is_empty() {
                                if let Err(e) = inject_text(&text) {
                                    eprintln!("Paste error: {e}");
                                } else {
                                    println!("[Voice Typer] Pasted: {}", text);
                                }
                            }
                        }
                        Err(e) => {
                            eprintln!("Finish error: {e}");
                            set_overlay_visible(&app, false);
                        }
                    }
                }
            }
            thread::sleep(Duration::from_millis(80));
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let vad_bytes = std::fs::read("../models/silero_vad.onnx")
        .expect("Failed to read ../models/silero_vad.onnx");
    let lid_bytes = std::fs::read("../models/tinylid.bin")
        .expect("Failed to read ../models/tinylid.bin");

    let threads = std::thread::available_parallelism()
        .map(|n| n.get().min(4))
        .unwrap_or(2);
    println!("[Voice Typer] Using {threads} CPU threads for TinyASR");

    let mut en_model = tinyasr::Models::load_file("../models/en-ru-uk.tzf", "../models/silero_vad.onnx")
        .expect("Failed to load English TinyASR model from ../models/en-ru-uk.tzf");
    en_model.set_threads(threads);

    let mut bn_model = tinyasr::Models::load_file("../models/bn.tzf", "../models/silero_vad.onnx")
        .expect("Failed to load Bangla TinyASR model from ../models/bn.tzf");
    bn_model.set_threads(threads);

    let mut lid = tinyasr::lid::Model::from_bytes(&lid_bytes)
        .expect("Failed to load TinyLID model from ../models/tinylid.bin");
    lid.set_vad(&vad_bytes)
        .expect("Failed to attach Silero VAD to TinyLID");

    let hotwords = load_hotwords();
    println!("[Voice Typer] Loaded {} custom word(s)", hotwords.len());

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            en_model: Arc::new(en_model),
            bn_model: Arc::new(bn_model),
            lid: Arc::new(Mutex::new(lid)),
            active_lang: Arc::new(Mutex::new("en".to_string())),
            hotwords: Mutex::new(hotwords),
            recording: Mutex::new(None),
        })
        .setup(|app| {
            spawn_hotkey_watcher(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_language,
            set_language,
            get_hotwords,
            set_hotwords,
            start_recording,
            stop_recording
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
