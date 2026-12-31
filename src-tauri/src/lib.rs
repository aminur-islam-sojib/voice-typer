use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::SampleFormat;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread::{self, JoinHandle};
use std::time::Duration;
use tauri::State;

struct RecordingHandle {
    stop: Arc<AtomicBool>,
    worker: JoinHandle<Result<String, String>>,
}

struct AppState {
    models: Arc<tinyasr::Models>,
    recording: Mutex<Option<RecordingHandle>>,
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

#[tauri::command]
fn start_recording(state: State<AppState>) -> Result<(), String> {
    let mut guard = state.recording.lock().map_err(|_| "State lock failed")?;
    if guard.is_some() {
        return Err("Already recording".into());
    }

    let stop = Arc::new(AtomicBool::new(false));
    let stop_flag = stop.clone();
    let models = state.models.clone();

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

        let mut session = tinyasr::Session::new(&models, "en", Default::default())
            .map_err(|e| format!("TinyASR session error: {e}"))?;

        let mut transcript = String::new();
        for event in session.push(&audio_16k).into_iter().chain(session.finish()) {
            match event {
                tinyasr::Event::Commit(words) => append_words(&mut transcript, &words),
                tinyasr::Event::Replace(words) => {
                    transcript.clear();
                    append_words(&mut transcript, &words);
                }
                _ => {}
            }
        }

        Ok(transcript.trim().to_string())
    });

    *guard = Some(RecordingHandle { stop, worker });
    Ok(())
}

#[tauri::command]
fn stop_recording(state: State<AppState>) -> Result<String, String> {
    let handle = state
        .recording
        .lock()
        .map_err(|_| "State lock failed")?
        .take()
        .ok_or("Not currently recording")?;

    handle.stop.store(true, Ordering::Relaxed);
    handle
        .worker
        .join()
        .map_err(|_| "Recorder thread crashed".to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let models = tinyasr::Models::load_file("../models/en-ru-uk.tzf", "../models/silero_vad.onnx")
        .expect("Failed to load TinyASR models from ../models/");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            models: Arc::new(models),
            recording: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![start_recording, stop_recording])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}