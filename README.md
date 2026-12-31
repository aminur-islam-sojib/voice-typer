# Voice Typer

A fast, **100% offline** bilingual (**English & বাংলা**) universal voice-typing desktop app for Linux (Debian / GNOME Wayland), built with **Tauri v2**, **Rust**, **React**, and Telegram's open-source **TinyASR** engine.

Press **`F9`** from any text field—Chrome, VS Code, Notes, Telegram, or Terminal—speak naturally, and your words paste straight at your cursor with clean punctuation and capitalization. No GPU, no cloud API, and no audio ever leaves your machine.

## Features

- **100% Offline & Private:** Runs locally on CPU using INT4-quantized Zipformer models (~35 MB per language).
- **Fast Transcription:** Single-pass `tinyasr::Transcription` across 4 CPU threads (~450 ms for 8s of speech; ~1.8s for 27s).
- **Bilingual English + বাংলা:** Press **`F10`** anytime (even mid-recording) to switch between **`EN`** and **`BN`**, or use optional **Auto** mode powered by **TinyLID** (~4.4 MB).
- **Mic-Reactive Wave Pill:** Always-on-top transparent floating pill with 5 Google-inspired color bars driven live by lock-free microphone RMS loudness.
- **Optional Live Preview:** Streams partial words inside the floating pill every ~550 ms while keeping a single clean `Ctrl + V` paste at the end (zero cursor/Backspace glitches).
- **Custom Words (Hotwords):** Persistent hotwords box (`models/hotwords.txt`) passed to `set_context_phrases` to improve spelling for names and technical terms.
- **System Tray + Close-to-Tray:** Lives quietly in the background with **Open Settings**, **Switch EN / BN**, and **Quit**.
- **Wayland Clipboard-Safe Pasting:** Saves your previous clipboard, copies UTF-8 text (full English & Bangla Unicode support) via `wl-copy`, sends `Ctrl + V` via `ydotool`, then restores your previous clipboard.

## Architecture

```text
GNOME Shortcut (F9 / F10)
        │
        ▼
  /tmp/voice-typer.{toggle,lang}
        │
        ▼
  Rust Backend (Tauri v2)
   ├── cpal Audio Capture (lock-free RMS → live wave bars)
   ├── TinyASR (single-pass Transcription + optional Session preview)
   ├── TinyLID + Silero VAD (optional Auto EN/BN detection)
   ├── Hotwords (set_context_phrases, persisted in models/hotwords.txt)
   └── Wayland Injector (wl-copy → ydotool Ctrl+V → restore clipboard)
```

## Prerequisites (Debian 13 / Trixie + GNOME Wayland)

1. **Rust toolchain:**
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   ```
2. **System packages:**
   ```bash
   sudo apt update && sudo apt install -y \
     libwebkit2gtk-4.1-dev build-essential curl wget file \
     libxdo-dev libssl-dev libayatana-appindicator3-dev \
     librsvg2-dev libasound2-dev pkg-config wl-clipboard
   ```
3. **`ydotool` (from `trixie-backports` on Debian 13):**
   ```bash
   echo "deb http://deb.debian.org/debian trixie-backports main" | sudo tee /etc/apt/sources.list.d/trixie-backports.list
   sudo apt update && sudo apt install -y -t trixie-backports ydotool
   sudo usermod -aG input $USER
   ```
   Reboot once so the `input` group takes effect and `ydotool.service` starts automatically.

## Setup

1. **Clone this repository & install frontend dependencies:**
   ```bash
   git clone https://github.com/aminur-islam-sojib/voice-typer.git
   cd voice-typer
   npm install
   ```

2. **Clone TinyASR source (sparse checkout, skips bundling all 38 model packs):**
   ```bash
   git clone --depth 1 --filter=blob:none --sparse https://github.com/dkaraush/tinyasr.git
   git -C tinyasr sparse-checkout set src include
   ```

3. **Download required models into `models/` (uncompressed):**
   - English pack: `en-ru-uk.tzf` (from `TelegramMessenger/TinyASR` on Hugging Face)
   - Bangla pack: `bn.tzf` (the `bn` `.tzf.gz` file from `TelegramMessenger/TinyASR`)
   - Silero VAD: `silero_vad.onnx`
   - TinyLID: `tinylid.bin`

   *(All `.gz` files must be decompressed before loading.)*

4. **Configure GNOME Custom Shortcuts:**
   Open **Settings → Keyboard → View and Customize Shortcuts → Custom Shortcuts**:
   - **Voice Typer Toggle:** Command `touch /tmp/voice-typer.toggle` → Shortcut **`F9`**
   - **Voice Typer Switch Language:** Command `touch /tmp/voice-typer.lang` → Shortcut **`F10`**

## Running & Building

- **Development:**
  ```bash
  npm run tauri dev
  ```
- **Optimized release binary:**
  ```bash
  npm run tauri build -- --no-bundle
  ```
  The compiled binary is written to `src-tauri/target/release/voice-typer` (launch from `src-tauri/` so `../models/` resolves cleanly).

## Credits

- Speech recognition engine & quantized INT4 models: [TinyASR](https://github.com/dkaraush/tinyasr) / [TelegramMessenger/TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) (Apache 2.0)
- Desktop framework: [Tauri v2](https://tauri.app/)
- Built by [Aminur Islam Sojib](https://github.com/aminur-islam-sojib)

## License

MIT
