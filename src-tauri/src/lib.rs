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
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

const TOGGLE_FILE: &str = "/tmp/voice-typer.toggle";
const LANG_TOGGLE_FILE: &str = "/tmp/voice-typer.lang";
// vt_model_file("hotwords.txt") now resolved via vt_model_file("hotwords.txt")
// vt_model_file("live_preview.txt") now resolved via vt_model_file("live_preview.txt")

struct RecordingHandle {
    stop: Arc<AtomicBool>,
    worker: JoinHandle<Result<String, String>>,
}

struct AppState {
    en_model: Arc<Mutex<Option<Arc<tinyasr::Models>>>>,
    bn_model: Arc<Mutex<Option<Arc<tinyasr::Models>>>>,
    lid: Arc<Mutex<Option<Arc<Mutex<tinyasr::lid::Model>>>>>,
    active_lang: Arc<Mutex<String>>, // "auto", "en", or "bn"
    hotwords: Mutex<Vec<String>>,
    live_preview: Arc<AtomicBool>,
    recording: Mutex<Option<RecordingHandle>>,
}

fn parse_hotwords(raw: &str) -> Vec<String> {
    raw.split([',', '\n'])
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

fn load_hotwords() -> Vec<String> {
    std::fs::read_to_string(vt_model_file("hotwords.txt"))
        .map(|s| parse_hotwords(&s))
        .unwrap_or_default()
}

fn load_live_preview() -> bool {
    std::fs::read_to_string(vt_model_file("live_preview.txt"))
        .map(|s| s.trim() != "0")
        .unwrap_or(true)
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

fn tail_chars(s: &str, max_chars: usize) -> String {
    let count = s.chars().count();
    if count <= max_chars {
        return s.to_string();
    }
    let skip = count - max_chars;
    let tail: String = s.chars().skip(skip).collect();
    format!("…{}", tail.trim_start())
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

    if vt_load_settings().restore_clipboard {
        if let Some(prev) = prev_clipboard {
        thread::sleep(Duration::from_millis(350));
        let _ = wl_copy(&prev);
    }
    }

    Ok(())
}

fn begin_recording(app: &AppHandle, state: &AppState) -> Result<(), String> {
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
    let en_model = state
        .en_model
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or("English model not downloaded yet — open Audio & System to download it.")?;
    let bn_model = state
        .bn_model
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or("Bangla model not downloaded yet — open Audio & System to download it.")?;
    let lid = state
        .lid
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or("TinyLID / VAD model not downloaded yet — open Audio & System to download it.")?;
    let preview_enabled = state.live_preview.load(Ordering::Relaxed);
    let app_handle = app.clone();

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
        let mic_level_bits = Arc::new(std::sync::atomic::AtomicU32::new(0.0f32.to_bits()));
        let lvl_f32 = mic_level_bits.clone();
        let lvl_i16 = mic_level_bits.clone();
        let err_fn = |err| eprintln!("Audio input error: {err}");

        let stream = match config.sample_format() {
            SampleFormat::F32 => device.build_input_stream(
                &config.into(),
                move |data: &[f32], _| {
                    if !data.is_empty() {
                        let sum_sq: f32 = data.iter().map(|s| s * s).sum();
                        let rms = (sum_sq / data.len() as f32).sqrt();
                        let norm = (rms * 9.0).clamp(0.0, 1.0);
                        lvl_f32.store(norm.to_bits(), Ordering::Relaxed);
                    }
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
                    if !data.is_empty() {
                        let scale = i16::MAX as f32;
                        let sum_sq: f32 = data.iter().map(|&s| { let f = s as f32 / scale; f * f }).sum();
                        let rms = (sum_sq / data.len() as f32).sqrt();
                        let norm = (rms * 9.0).clamp(0.0, 1.0);
                        lvl_i16.store(norm.to_bits(), Ordering::Relaxed);
                    }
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

        // Optional live streaming preview (only for the floating pill; never types into apps)
        let mut preview_lang = active_lang
            .lock()
            .map(|g| if g.as_str() == "bn" { "bn" } else { "en" })
            .unwrap_or("en")
            .to_string();
        let mut preview_session: Option<tinyasr::Session<'_>> = if preview_enabled {
            let m = if preview_lang == "bn" { &bn_model } else { &en_model };
            tinyasr::Session::new(m, &preview_lang, Default::default()).ok()
        } else {
            None
        };
        let mut preview_committed = String::new();
        let mut preview_cursor = 0usize;
        let mut last_preview = Instant::now();
        let min_chunk_samples = (sample_rate as usize * channels) / 2; // ~500ms

        let _ = app_handle.emit("live-preview", "");

        let mut smooth_level = 0.0f32;
        while !stop_flag.load(Ordering::Relaxed) {
            thread::sleep(Duration::from_millis(35));
            let target = f32::from_bits(mic_level_bits.load(Ordering::Relaxed));
            smooth_level = if target > smooth_level {
                smooth_level * 0.35 + target * 0.65 // fast attack
            } else {
                smooth_level * 0.72 + target * 0.28 // smooth decay
            };
            let _ = app_handle.emit("mic-level", smooth_level);

            if preview_enabled && last_preview.elapsed() >= Duration::from_millis(550) {
                // Re-sync preview session if user pressed F10 mid-recording
                let current_lang = active_lang
                    .lock()
                    .map(|g| if g.as_str() == "bn" { "bn" } else { "en" })
                    .unwrap_or("en")
                    .to_string();
                if current_lang != preview_lang {
                    preview_lang = current_lang;
                    preview_committed.clear();
                    let m = if preview_lang == "bn" { &bn_model } else { &en_model };
                    preview_session = tinyasr::Session::new(m, &preview_lang, Default::default()).ok();
                }

                let chunk: Vec<f32> = if let Ok(buf) = raw_samples.lock() {
                    if buf.len().saturating_sub(preview_cursor) >= min_chunk_samples {
                        let end = buf.len() - (buf.len() % channels);
                        if end > preview_cursor {
                            let slice = buf[preview_cursor..end].to_vec();
                            preview_cursor = end;
                            slice
                        } else {
                            Vec::new()
                        }
                    } else {
                        Vec::new()
                    }
                } else {
                    Vec::new()
                };

                if !chunk.is_empty() {
                    if let Some(ref mut sess) = preview_session {
                        let chunk_16k = to_mono_16k(&chunk, channels, sample_rate);
                        let mut partial = String::new();
                        for ev in sess.push(&chunk_16k) {
                            match ev {
                                tinyasr::Event::Commit(words) => {
                                    append_words(&mut preview_committed, &words);
                                }
                                tinyasr::Event::Replace(words) => {
                                    preview_committed.clear();
                                    append_words(&mut preview_committed, &words);
                                }
                                tinyasr::Event::Partial { open, tail } => {
                                    partial.clear();
                                    append_words(&mut partial, &open);
                                    append_words(&mut partial, &tail);
                                }
                                _ => {}
                            }
                        }
                        let mut display = preview_committed.clone();
                        if !partial.is_empty() {
                            if !display.is_empty() {
                                display.push(' ');
                            }
                            display.push_str(&partial);
                        }
                        let trimmed = display.trim();
                        if !trimmed.is_empty() {
                            let _ = app_handle.emit("live-preview", tail_chars(trimmed, 36));
                        }
                    }
                }
                last_preview = Instant::now();
            }
        }
        drop(stream);
        drop(preview_session);
        let _ = app_handle.emit("mic-level", 0.0f32);

        let captured = raw_samples
            .lock()
            .map_err(|_| "Audio buffer lock failed")?
            .clone();
        let audio_16k = to_mono_16k(&captured, channels, sample_rate);

        let audio_secs = audio_16k.len() as f32 / tinyasr::SAMPLE_RATE as f32;
        let t_start = Instant::now();

        // Read the latest selected language AFTER speaking finishes (so F10 works even mid-recording!)
        let mode = active_lang
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| "en".to_string());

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
        let t_asr = Instant::now();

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
            "[Voice Typer] Audio: {audio_secs:.1}s | LID: {lid_ms}ms | ASR: {asr_ms}ms (beam={beam}, hotwords={}, preview={preview_enabled})",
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
    vt_push_history(&text, &state.active_lang.lock().ok().map(|l| l.clone()).unwrap_or_else(|| "en".to_string()));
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
    let _ = std::fs::write(vt_model_file("hotwords.txt"), parsed.join("\n"));
    let count = parsed.len();
    *state.hotwords.lock().map_err(|_| "State lock failed")? = parsed;
    println!("[Voice Typer] Saved {count} custom word(s)");
    Ok(count)
}

#[tauri::command]
fn get_live_preview(state: State<AppState>) -> bool {
    state.live_preview.load(Ordering::Relaxed)
}

#[tauri::command]
fn set_live_preview(enabled: bool, state: State<AppState>) -> bool {
    state.live_preview.store(enabled, Ordering::Relaxed);
    let _ = std::fs::write(vt_model_file("live_preview.txt"), if enabled { "1" } else { "0" });
    println!("[Voice Typer] Live preview in pill: {enabled}");
    enabled
}

#[tauri::command]
fn start_recording(app: AppHandle, state: State<AppState>) -> Result<(), String> {
    begin_recording(&app, &state)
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
        vt_position_overlay(app, &vt_load_settings().pill_position);
            let _ = win.show();

        } else {
            let _ = win.hide();
        }
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Open Settings", true, None::<&str>)?;
    let lang_item = MenuItem::with_id(app, "toggle_lang", "Switch EN / BN", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit Voice Typer", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_item, &lang_item, &quit_item])?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Voice Typer (F9: Dictate | F10: EN/BN)")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            }
            "toggle_lang" => {
                let state = app.state::<AppState>();
                let is_rec = state.recording.lock().map(|g| g.is_some()).unwrap_or(false);
                if let Ok(mut guard) = state.active_lang.lock() {
                    let next = if guard.as_str() == "bn" { "en" } else { "bn" };
                    *guard = next.to_string();
                    println!("[Voice Typer] Tray switched language -> {next}");
                    if !is_rec {
                        set_overlay_visible(app, true);
                        let app_emit = app.clone();
                        let next_str = next.to_string();
                        thread::spawn(move || {
                            thread::sleep(Duration::from_millis(35));
                            let _ = app_emit.emit("lang-changed", next_str);
                            let _ = app_emit.emit("hotkey-status", "lang-flash");
                        });
                        let app_hide = app.clone();
                        thread::spawn(move || {
                            thread::sleep(Duration::from_millis(900));
                            let st = app_hide.state::<AppState>();
                            let now_rec = st.recording.lock().map(|g| g.is_some()).unwrap_or(false);
                            if !now_rec {
                                set_overlay_visible(&app_hide, false);
                            }
                        });
                    } else {
                        let _ = app.emit("lang-changed", next);
                    }
                }
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    let _tray = builder.build(app)?;
    Ok(())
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
                        let app_hide = app.clone();
                        thread::spawn(move || {
                            thread::sleep(Duration::from_millis(900));
                            let st = app_hide.state::<AppState>();
                            let now_rec = st.recording.lock().map(|g| g.is_some()).unwrap_or(false);
                            if !now_rec {
                                set_overlay_visible(&app_hide, false);
                            }
                        });
                    } else {
                        let _ = app.emit("lang-changed", next);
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
                        .unwrap_or_else(|_| "en".to_string());
                    if let Err(e) = begin_recording(&app, &state) {
                        eprintln!("Start error: {e}");
                    } else {
                        println!("[Voice Typer] Listening ({mode})...");
                        let _ = app.emit("lang-changed", mode);
                        let _ = app.emit("live-preview", "");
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
                            let _ = app.emit("live-preview", "");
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

#[tauri::command]
fn toggle_from_overlay() -> Result<(), String> {
    println!("[Voice Typer] Enter pressed on overlay -> stopping");
    std::fs::write("/tmp/voice-typer.toggle", "").map_err(|e| e.to_string())
}


// === voice-typer: settings_v1 ===
#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(default)]
pub struct AppSettings {
    pub pill_position: String,
    pub wave_theme: String,
    pub enter_to_stop: bool,
    pub live_preview: bool,
    pub default_lang: String,
    pub restore_clipboard: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            pill_position: "bottom-center".to_string(),
            wave_theme: "google".to_string(),
            enter_to_stop: true,
            live_preview: true,
            default_lang: "en".to_string(),
            restore_clipboard: true,
        }
    }
}

fn vt_settings_path() -> std::path::PathBuf {
    vt_model_file("settings.json")
}

fn vt_load_settings() -> AppSettings {
    std::fs::read_to_string(vt_settings_path())
        .ok()
        .and_then(|s| serde_json::from_str::<AppSettings>(&s).ok())
        .unwrap_or_default()
}

pub fn vt_position_overlay(app: &tauri::AppHandle, position: &str) {
    use tauri::Manager;
    let Some(overlay) = app.get_webview_window("overlay") else {
        return;
    };
    let Ok(Some(monitor)) = overlay.current_monitor() else {
        return;
    };
    let m_size = monitor.size();
    let m_pos = monitor.position();
    let w_size = overlay.outer_size().unwrap_or(tauri::PhysicalSize {
        width: 440,
        height: 78,
    });
    let margin_x: i32 = 32;
    let margin_top: i32 = 46;
    let margin_bottom: i32 = 52;

    let mw = m_size.width as i32;
    let mh = m_size.height as i32;
    let ww = w_size.width as i32;
    let wh = w_size.height as i32;

    let (x, y) = match position {
        "top-left" => (m_pos.x + margin_x, m_pos.y + margin_top),
        "top-center" => (m_pos.x + (mw - ww) / 2, m_pos.y + margin_top),
        "top-right" => (m_pos.x + mw - ww - margin_x, m_pos.y + margin_top),
        "bottom-left" => (m_pos.x + margin_x, m_pos.y + mh - wh - margin_bottom),
        "bottom-right" => (m_pos.x + mw - ww - margin_x, m_pos.y + mh - wh - margin_bottom),
        _ => (m_pos.x + (mw - ww) / 2, m_pos.y + mh - wh - margin_bottom),
    };

    let _ = overlay.set_position(tauri::PhysicalPosition::new(x, y));
}

#[tauri::command]
fn get_settings() -> AppSettings {
    vt_load_settings()
}

#[tauri::command]
fn save_settings(app: tauri::AppHandle, state: tauri::State<AppState>, settings: AppSettings) -> Result<(), String> {
    state.live_preview.store(settings.live_preview, Ordering::Relaxed);
    use tauri::Emitter;
    if let Some(parent) = vt_settings_path().parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let json = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    std::fs::write(vt_settings_path(), json).map_err(|e| e.to_string())?;

    // Keep existing live_preview.txt toggle in sync
    let _ = std::fs::write(vt_model_file("live_preview.txt"),
        if settings.live_preview { "1" } else { "0" },
    );

    vt_position_overlay(&app, &settings.pill_position);
    let _ = app.emit("settings-updated", &settings);
    Ok(())
}

#[tauri::command]
fn preview_overlay(app: tauri::AppHandle, position: String) -> Result<(), String> {
    use tauri::Manager;
    vt_position_overlay(&app, &position);
    if let Some(overlay) = app.get_webview_window("overlay") {
        let _ = overlay.set_always_on_top(true);
        let _ = overlay.show();
        let overlay_clone = overlay.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(1900));
            let _ = overlay_clone.hide();
        });
    }
    Ok(())
}

#[tauri::command]
fn get_hotwords_text() -> String {
    std::fs::read_to_string(vt_model_file("hotwords.txt")).unwrap_or_default()
}

#[tauri::command]
fn save_hotwords_text(text: String, state: tauri::State<AppState>) -> Result<(), String> {
    if let Ok(mut list) = state.hotwords.lock() { *list = parse_hotwords(&text); }
    let _ = Ok::<(), std::io::Error>(());
    std::fs::write(vt_model_file("hotwords.txt"), text).map_err(|e| e.to_string())
}
// === end voice-typer: settings_v1 ===


// === voice-typer: settings_v2 ===
#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct SystemHealth {
    pub en_model: bool,
    pub bn_model: bool,
    pub vad_model: bool,
    pub lid_model: bool,
    pub wl_clipboard: bool,
    pub ydotool: bool,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct HistoryEntry {
    pub text: String,
    pub lang: String,
    pub timestamp: String,
}

fn vt_cmd_exists(name: &str) -> bool {
    std::process::Command::new("which")
        .arg(name)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

#[tauri::command]
fn get_system_health() -> SystemHealth {
    SystemHealth {
        en_model: vt_model_file("en-ru-uk.tzf").as_path().exists(),
        bn_model: vt_model_file("bn.tzf").as_path().exists(),
        vad_model: vt_model_file("silero_vad.onnx").as_path().exists(),
        lid_model: vt_model_file("tinylid.bin").as_path().exists(),
        wl_clipboard: vt_cmd_exists("wl-copy") && vt_cmd_exists("wl-paste"),
        ydotool: vt_cmd_exists("ydotool"),
    }
}

#[tauri::command]
fn list_microphones() -> Vec<String> {
    // On Debian/GNOME (PipeWire/PulseAudio), read the real friendly mic names
    // (skipping speaker ".monitor" loopbacks).
    let mut names = Vec::new();
    if let Ok(out) = std::process::Command::new("pactl")
        .args(["list", "sources"])
        .output()
    {
        if out.status.success() {
            let text = String::from_utf8_lossy(&out.stdout);
            let mut is_monitor = false;
            let mut desc: Option<String> = None;

            let flush = |is_mon: bool, d: &mut Option<String>, list: &mut Vec<String>| {
                if !is_mon {
                    if let Some(name) = d.take() {
                        let clean = name.trim().to_string();
                        if !clean.is_empty() && !list.contains(&clean) {
                            list.push(clean);
                        }
                    }
                } else {
                    *d = None;
                }
            };

            for line in text.lines() {
                let t = line.trim();
                if t.starts_with("Source #") {
                    flush(is_monitor, &mut desc, &mut names);
                    is_monitor = false;
                    desc = None;
                } else if let Some(rest) = t.strip_prefix("Name:") {
                    if rest.trim().ends_with(".monitor") {
                        is_monitor = true;
                    }
                } else if let Some(rest) = t.strip_prefix("Description:") {
                    let val = rest.trim();
                    if val.to_lowercase().starts_with("monitor of ") {
                        is_monitor = true;
                    } else {
                        desc = Some(val.to_string());
                    }
                }
            }
            flush(is_monitor, &mut desc, &mut names);
        }
    }

    if !names.is_empty() {
        return names;
    }

    // Fallback: filtered cpal input devices (hide noisy virtual ALSA aliases)
    use cpal::traits::{DeviceTrait, HostTrait};
    let skip = [
        "null", "discard", "surround", "iec958", "hdmi", "spdif",
        "samplerate", "speexrate", "lavrate", "upmix", "vdownmix",
        "dmix", "dsnoop", "usbstream", "oss",
    ];
    let host = cpal::default_host();
    if let Ok(devices) = host.input_devices() {
        for dev in devices {
            if let Ok(name) = dev.name() {
                let low = name.to_lowercase();
                if !name.is_empty()
                    && !skip.iter().any(|k| low.contains(k))
                    && !names.contains(&name)
                {
                    names.push(name);
                }
            }
        }
    }
    names
}

#[tauri::command]
fn get_selected_mic() -> String {
    std::fs::read_to_string(vt_model_file("mic.txt"))
        .unwrap_or_default()
        .trim()
        .to_string()
}

#[tauri::command]
fn save_selected_mic(name: String) -> Result<(), String> {
    let _ = Ok::<(), std::io::Error>(());
    std::fs::write(vt_model_file("mic.txt"), name.trim()).map_err(|e| e.to_string())
}

fn vt_history_path() -> std::path::PathBuf {
    vt_model_file("history.json")
}

#[allow(dead_code)]
pub fn vt_push_history(text: &str, lang: &str) {
    let clean = text.trim();
    if clean.is_empty() {
        return;
    }
    let mut items: Vec<HistoryEntry> = std::fs::read_to_string(vt_history_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    let ts = std::process::Command::new("date")
        .arg("+%H:%M · %b %d")
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "just now".to_string());

    items.insert(
        0,
        HistoryEntry {
            text: clean.to_string(),
            lang: lang.to_uppercase(),
            timestamp: ts,
        },
    );
    items.truncate(20);
    if let Ok(json) = serde_json::to_string_pretty(&items) {
        let _ = Ok::<(), std::io::Error>(());
        let _ = std::fs::write(vt_history_path(), json);
    }
}

#[tauri::command]
fn get_history() -> Vec<HistoryEntry> {
    std::fs::read_to_string(vt_history_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

#[tauri::command]
fn clear_history() -> Result<(), String> {
    let _ = Ok::<(), std::io::Error>(());
    std::fs::write(vt_history_path(), "[]").map_err(|e| e.to_string())
}
// === end voice-typer: settings_v2 ===


// === voice-typer: evdev_enter_v1 ===
#[cfg(target_os = "linux")]
fn spawn_enter_key_watcher(app: AppHandle) {
    use std::io::Read;
    use std::os::unix::fs::OpenOptionsExt;

    std::thread::spawn(move || {
        // Non-blocking read-only flag on Linux (O_NONBLOCK = 0x800)
        const O_NONBLOCK: i32 = 0x800;
        const EV_KEY: u16 = 1;
        const KEY_ENTER: u16 = 28;
        const KEY_KPENTER: u16 = 96;

        let open_event_devices = || -> Vec<std::fs::File> {
            let mut devs = Vec::new();
            if let Ok(entries) = std::fs::read_dir("/dev/input") {
                for entry in entries.flatten() {
                    let path = entry.path();
                    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                    if !name.starts_with("event") {
                        continue;
                    }
                    if let Ok(f) = std::fs::OpenOptions::new()
                        .read(true)
                        .custom_flags(O_NONBLOCK)
                        .open(&path)
                    {
                        devs.push(f);
                    }
                }
            }
            devs
        };

        let mut active_devs: Vec<std::fs::File> = Vec::new();
        let mut was_recording = false;
        let mut buf = [0u8; 24];

        loop {
            let is_rec = app
                .state::<AppState>()
                .recording
                .lock()
                .map(|g| g.is_some())
                .unwrap_or(false);
            let enabled = vt_load_settings().enter_to_stop;

            if !is_rec || !enabled {
                if was_recording {
                    active_devs.clear();
                    was_recording = false;
                }
                std::thread::sleep(std::time::Duration::from_millis(80));
                continue;
            }

            if !was_recording {
                active_devs = open_event_devices();
                // Drain any buffered old key events so F9 doesn't cause a false trigger
                for f in &mut active_devs {
                    while f.read(&mut buf).unwrap_or(0) == 24 {}
                }
                was_recording = true;
                println!(
                    "[Voice Typer] Enter-to-stop armed ({} input device(s))",
                    active_devs.len()
                );
            }

            let mut triggered = false;
            for f in &mut active_devs {
                while f.read(&mut buf).unwrap_or(0) == 24 {
                    let ev_type = u16::from_ne_bytes([buf[16], buf[17]]);
                    let ev_code = u16::from_ne_bytes([buf[18], buf[19]]);
                    let ev_value = i32::from_ne_bytes([buf[20], buf[21], buf[22], buf[23]]);
                    if ev_type == EV_KEY
                        && (ev_code == KEY_ENTER || ev_code == KEY_KPENTER)
                        && ev_value == 1
                    {
                        triggered = true;
                        break;
                    }
                }
                if triggered {
                    break;
                }
            }

            if triggered {
                println!("[Voice Typer] Enter detected -> stopping & pasting");
                let _ = std::fs::write("/tmp/voice-typer.toggle", "");
                active_devs.clear();
                was_recording = false;
                // Debounce so the toggle doesn't fire twice
                std::thread::sleep(std::time::Duration::from_millis(650));
            } else {
                std::thread::sleep(std::time::Duration::from_millis(25));
            }
        }
    });
}
// === end voice-typer: evdev_enter_v1 ===


// === voice-typer: deb_paths_v1 ===
fn vt_models_dir() -> std::path::PathBuf {
    let base = std::env::var_os("XDG_DATA_HOME")
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".local/share")))
        .unwrap_or_else(|| std::path::PathBuf::from("."));
    let dir = base.join("voice-typer").join("models");
    let _ = std::fs::create_dir_all(&dir);
    dir
}

fn vt_model_file(name: &str) -> std::path::PathBuf {
    vt_models_dir().join(name)
}
// === end voice-typer: deb_paths_v1 ===


// === voice-typer: model_downloader_v1 ===
#[tauri::command]
async fn download_model(app: AppHandle, key: String) -> Result<String, String> {
    let (url, out_name) = match key.as_str() {
        "en" => (
            "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-ru-uk.tzf.gz",
            "en-ru-uk.tzf",
        ),
        "bn" => (
            "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/bn.tzf.gz",
            "bn.tzf",
        ),
        "vad" => (
            "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz",
            "silero_vad.onnx",
        ),
        "lid" => (
            "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tinylid.bin.gz",
            "tinylid.bin",
        ),
        _ => return Err(format!("Unknown model key: {key}")),
    };

    let dir = {
        let base = std::env::var_os("XDG_DATA_HOME")
            .map(std::path::PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".local/share")));
        if let Some(b) = base {
            let xdg = b.join("voice-typer").join("models");
            if xdg.exists() || !std::path::Path::new("../models").exists() {
                xdg
            } else {
                std::path::PathBuf::from("../models")
            }
        } else {
            std::path::PathBuf::from("../models")
        }
    };
    let _ = std::fs::create_dir_all(&dir);

    let gz_path = dir.join(format!("{out_name}.gz"));
    let out_path = dir.join(out_name);
    let tmp_path = dir.join(format!("{out_name}.tmp"));
    let url_s = url.to_string();
    let out_s = out_name.to_string();

    tauri::async_runtime::spawn_blocking(move || -> Result<String, String> {
        println!("[Voice Typer] Downloading {out_s} ...");
        let dl = std::process::Command::new("curl")
            .args(["-fL", "--retry", "2", "-o"])
            .arg(&gz_path)
            .arg(&url_s)
            .output()
            .map_err(|e| format!("Failed to run curl: {e}"))?;

        if !dl.status.success() {
            let _ = std::fs::remove_file(&gz_path);
            let err = String::from_utf8_lossy(&dl.stderr);
            return Err(format!("Download failed: {}", err.trim()));
        }

        let gz_out = std::process::Command::new("gzip")
            .args(["-dc"])
            .arg(&gz_path)
            .output()
            .map_err(|e| format!("Failed to run gzip: {e}"))?;

        if !gz_out.status.success() {
            let _ = std::fs::remove_file(&gz_path);
            return Err("Failed to decompress model (.gz)".to_string());
        }

        std::fs::write(&tmp_path, &gz_out.stdout)
            .map_err(|e| format!("Failed to write {out_s}: {e}"))?;
        std::fs::rename(&tmp_path, &out_path)
            .map_err(|e| format!("Failed to finalize {out_s}: {e}"))?;
        let _ = std::fs::remove_file(&gz_path);

        println!("[Voice Typer] Saved {out_s} -> {}", out_path.display());
        Ok(out_s)
    })
    .await
    .map_err(|e| e.to_string())??;
    vt_reload_models(&app);
    Ok(key)
}
// === end voice-typer: model_downloader_v1 ===


// === voice-typer: optional_models_v1 ===
fn vt_load_models_opt() -> (
    Option<Arc<tinyasr::Models>>,
    Option<Arc<tinyasr::Models>>,
    Option<Arc<Mutex<tinyasr::lid::Model>>>,
) {
    let threads = std::thread::available_parallelism()
        .map(|n| n.get().min(4))
        .unwrap_or(2);

    let vad_path = vt_model_file("silero_vad.onnx");
    let en_path = vt_model_file("en-ru-uk.tzf");
    let bn_path = vt_model_file("bn.tzf");
    let lid_path = vt_model_file("tinylid.bin");

    let en_model = if en_path.exists() && vad_path.exists() {
        tinyasr::Models::load_file(&en_path, &vad_path)
            .ok()
            .map(|mut m| {
                m.set_threads(threads);
                Arc::new(m)
            })
    } else {
        None
    };

    let bn_model = if bn_path.exists() && vad_path.exists() {
        tinyasr::Models::load_file(&bn_path, &vad_path)
            .ok()
            .map(|mut m| {
                m.set_threads(threads);
                Arc::new(m)
            })
    } else {
        None
    };

    let lid = if lid_path.exists() && vad_path.exists() {
        let vad_bytes = std::fs::read(&vad_path).ok();
        let lid_bytes = std::fs::read(&lid_path).ok();
        match (vad_bytes, lid_bytes) {
            (Some(vb), Some(lb)) => tinyasr::lid::Model::from_bytes(&lb)
                .ok()
                .and_then(|mut l| l.set_vad(&vb).ok().map(|_| Arc::new(Mutex::new(l)))),
            _ => None,
        }
    } else {
        None
    };

    println!(
        "[Voice Typer] Models loaded -> EN: {}, BN: {}, LID: {} ({threads} threads)",
        en_model.is_some(),
        bn_model.is_some(),
        lid.is_some()
    );
    (en_model, bn_model, lid)
}

fn vt_reload_models(app: &AppHandle) {
    let (en, bn, lid) = vt_load_models_opt();
    let st = app.state::<AppState>();
    if let Ok(mut g) = st.en_model.lock() {
        *g = en;
    }
    if let Ok(mut g) = st.bn_model.lock() {
        *g = bn;
    }
    if let Ok(mut g) = st.lid.lock() {
        *g = lid;
    }
}
// === end voice-typer: optional_models_v1 ===

pub fn run() {
    let (en_model, bn_model, lid) = vt_load_models_opt();

    let hotwords = load_hotwords();
    let live_preview = load_live_preview();
    println!(
        "[Voice Typer] Loaded {} custom word(s) | Live preview: {live_preview}",
        hotwords.len()
    );

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            en_model: Arc::new(Mutex::new(en_model)),
            bn_model: Arc::new(Mutex::new(bn_model)),
            lid: Arc::new(Mutex::new(lid)),
            active_lang: Arc::new(Mutex::new("en".to_string())),
            hotwords: Mutex::new(hotwords),
            live_preview: Arc::new(AtomicBool::new(live_preview)),
            recording: Mutex::new(None),
        })
        .setup(|app| {
            setup_tray(app.handle())?;
            spawn_hotkey_watcher(app.handle().clone());
            #[cfg(target_os = "linux")]
            spawn_enter_key_watcher(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_language,
            set_language,
            get_hotwords,
            set_hotwords,
            get_live_preview,
            set_live_preview,
            start_recording,
            stop_recording, toggle_from_overlay, get_settings, save_settings, preview_overlay, get_hotwords_text, save_hotwords_text, get_system_health, list_microphones, get_selected_mic, save_selected_mic, get_history, clear_history, download_model,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
