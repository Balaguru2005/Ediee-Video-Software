# Desktop app

**Status: written, not yet compiled.** The machine this was developed on blocks unsigned programs (Windows Smart App Control), which stops Rust from building anything. Expect to fix compile errors on the first build. The interface itself is shared with the web app, builds, and is tested there.

## Build it

1. Install [Rust](https://rustup.rs) and the [Tauri requirements](https://tauri.app/start/prerequisites/) for your system. On Windows that is the Visual Studio C++ build tools.
2. Run `npm install`, then `npm run test:rust`.
3. Run `npm run dev:desktop`, or `npm run build:desktop` for an installer.

`.github/workflows/ci.yml` does the same on GitHub's Windows machines, which is the easiest way to get a first build without changing security settings on your own PC.

## FFmpeg

Optional. It adds AVI export, extra encoders, and conversion of files the web view cannot decode. The app looks at `OVE_FFMPEG`, then beside its own executable, then on the PATH.

## Check after the first build

- Create, save, reopen, duplicate and delete a project.
- Import by dialog and by dropping a file; relink a moved file.
- Export through both the built-in encoder and FFmpeg, and cancel each once.
- Download a model and run it.
