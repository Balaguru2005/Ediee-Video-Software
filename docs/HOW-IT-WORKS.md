# How Open Video Editor works

Open Video Editor is a free video editor that runs in the browser. Your videos stay on your computer: there is no server, account or watermark. The only thing it downloads is an AI model, and only when you press **Download**.

**The main idea:** the original video is never changed. A project is a list of instructions, such as "show seconds 2–5 of clip.mp4, make it brighter, add this title". The editor follows those instructions live for the preview, and again to create the final file.

## Overall flow

```
          YOU  (import, cut, add text, press play)
                          │
                          ▼
┌────────────────────────────────────────────────────┐
│ INTERFACE          React + Tailwind                │
│ dashboard · media · preview · timeline · inspector │
└─────────────────────────┬──────────────────────────┘
                          │ every edit
                          ▼
┌────────────────────────────────────────────────────┐
│ PROJECT (instructions only)    Zustand + Immer     │
│ tracks → clips → effects, text, keyframes          │
│ undo history · autosave                            │
└──────┬──────────────────┬───────────────────┬──────┘
       ▼                  ▼                   ▼
┌──────────────┐  ┌───────────────┐  ┌────────────────┐
│ PICTURE      │  │ SOUND         │  │ LOCAL AI       │
│ WebCodecs +  │  │ Web Audio     │  │ ONNX Runtime   │
│ WebGL 2      │  │ mixer         │  │ in a worker    │
└──────┬───────┘  └───────┬───────┘  └───────┬────────┘
       └────────┬─────────┘                  │
                │                 results become new clips,
        ┌───────┴────────┐        files or keyframes
        ▼                ▼
  LIVE PREVIEW       EXPORT  →  MP4 / MOV / WebM

Storage: IndexedDB (projects) + browser private files (media)
```

## Step by step

### 1. Import

The editor checks what a file really contains, copies it into the browser's private storage, and creates thumbnails and a sound waveform. Damaged files are refused with a reason.

### 2. Edit

Each cut, move or trim produces a new version of the project. Undo returns to the previous version. Changes save automatically.

### 3. Show a frame

```
Playhead at frame 40
   → which clips are visible here?
   → decode those exact pictures              (WebCodecs)
   → position, crop, green screen, mask       (WebGL, on the GPU)
   → effects → transitions → layers combined
   → screen
```

### 4. Play

Sound acts as the clock and the picture follows it, which keeps them in sync.

### 5. Export

Export uses the same drawing and sound code as the preview, so the result should match what you saw.

```
each frame drawn → video encoder ─┐
                                  ├→ joined into one file → saved
sound mixed      → audio encoder ─┘
```

### 6. AI tools

The first time, you download a model and the editor checks that the file is genuine. After that it works offline.

| AI tool | Model |
| --- | --- |
| Speech to subtitles | Whisper (Tiny, Base, Small, and one trained on Tamil). Thanglish is made from its Tamil text by rules and a list of English words |
| Text to narration (English) | Kokoro 82M |
| Background removal | MODNet |
| Object tracking, smart reframe | YOLOS Tiny |
| Image enlarging | Swin2SR |

## Tools used

| Area | Tool | Purpose |
| --- | --- | --- |
| Language | TypeScript 6 | Main code |
| Interface | React 19, Tailwind CSS 4 | Screens and styling |
| | Lucide, Framer Motion, React Router | Icons, animation, page navigation |
| State | Zustand, Immer | Current project and safe edits |
| Validation | Zod | Checks project files before opening |
| Video | WebCodecs, Mediabunny | Decode and encode; read and write video files |
| Graphics | WebGL 2 | Effects, transitions, layers |
| Audio | Web Audio | Mixing, filters, playback |
| AI | Transformers.js, ONNX Runtime | Run models locally |
| Storage | IndexedDB, OPFS, Cache API | Projects, media, AI models |
| Offline | vite-plugin-pwa | Lets the web app open without internet |
| Build and tests | Vite, Vitest, Playwright, ESLint | Run, build and check the code |
| Desktop | Tauri 2, Rust, SQLite, FFmpeg (optional) | Desktop app: **written, but not yet compiled or run** |

## Folder structure

```
├── apps/
│   ├── web/                browser version
│   └── desktop/            Tauri version
├── packages/
│   ├── editor-ui/          everything you see
│   ├── project-engine/     loading, undo, autosave
│   ├── timeline-engine/    cut, trim, move, snap
│   ├── animation-engine/   keyframes
│   ├── effects-engine/     effects and color
│   ├── transition-engine/  transitions
│   ├── render-engine/      draws frames, exports
│   ├── media-engine/       reads media, thumbnails, proxies
│   ├── audio-engine/       mixing, pitch, noise reduction
│   ├── ai-engine/          models and tracking
│   ├── platform-adapters/  web and desktop differences
│   └── shared-types/       project format
├── tests/                  browser tests
└── docs/                   documentation
```

The web and desktop versions share almost all of this code. Mainly `platform-adapters` differs, because each version stores files in its own way.

## Back up your work

Clearing the browser's site data deletes projects and imported media. An exported project file saves your edits but not the videos, so keep the original videos too.

## Read more

- [Architecture](ARCHITECTURE.md): design decisions and how to add effects, transitions and models
- [Status and roadmap](STATUS.md): what is tested and what is missing
- [Privacy and security](PRIVACY.md)
