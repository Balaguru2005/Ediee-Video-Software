# Architecture

## Main decisions

**One renderer.** Preview and export both draw through the same WebGL 2 compositor, on web and desktop. What you see is what is exported, and an effect is written once.

**One editing core.** Everything except `platform-adapters` and the two `apps` is shared. Desktop differs only in where bytes live and in optional FFmpeg support.

**Frames are integers.** Timeline positions are whole project frames; frame rates are fractions such as 30000/1001. Positions inside source media are integer microseconds, because footage may have any frame rate.

**Edits never touch media.** A project stores instructions. Mattes, stills, proxies and recordings become new files.

**Audio is the clock.** Playback time comes from the audio device and the picture follows it, so they cannot drift.

## Packages

| Package | Responsibility |
| --- | --- |
| `shared-types` | Project schema (Zod), time math, `PlatformAdapter` |
| `project-engine` | Validation, migrations, undo history, autosave |
| `timeline-engine` | Pure edits: `(Project, arguments) => Project` |
| `animation-engine` | Keyframes, easing, presets |
| `effects-engine`, `transition-engine` | Definitions, parameters and GLSL |
| `render-engine` | Frame graph, compositor, text, export |
| `media-engine` | Probing, decoding, thumbnails, waveforms, proxies, motion and scene analysis |
| `audio-engine` | Mixer, playback, DSP worker |
| `ai-engine` | Model registry and manager, AI worker, tracking |
| `platform-adapters` | Web (IndexedDB, OPFS) and desktop (Tauri commands) |
| `editor-ui` | React interface and session state |

## How a frame is drawn

1. `buildFrameGraph(project, frame)` works out layers, animation, transitions and source times. It is pure and unit-tested.
2. `PictureStore` decodes the needed pictures with WebCodecs. Each clip has its own sequential reader.
3. `Compositor` places each layer (transform, crop, key, matte, mask), runs its effects, mixes transitions and blends.

## How sound is mixed

`AudioMixer.render(project, start, duration)` renders any window with an `OfflineAudioContext`. Clips with reverb, echo or filters start early so chunk seams are inaudible. Speed, pitch, reverse and noise reduction run once per clip in a worker and are cached.

## Project format

A `.ovep` file is JSON described by `projectSchema` in `packages/shared-types/src/schema.ts`. Media is referenced by a locator only its platform understands: `opfs:<id>` on the web, an absolute path on desktop. After moving a project between devices, relink its media.

`schemaVersion` changes when the format does. Add a function to `migrations` in `project-engine/src/serialize.ts`; newer files are refused with a clear message.

## Adding things

- **Effect:** add an entry to `EFFECTS`, or to `PREMIUM_EFFECTS` in `effects-engine/src/premium.ts`, which it includes. The panel, sliders, presets and shader test pick it up.
- **Filter:** add a row to `FILTERS` in `effects-engine/src/filters.ts`. The shader and the swatch are both made from it.
- **Sticker:** add an SVG to `STICKERS` in `editor-ui/src/stickers.ts`.
- **Transition:** add an entry to `TRANSITIONS` (fast camera, 3D, light and liquid ones live in `transition-engine/src/premium.ts`) and give it a category. At `t = 0` it must show the first clip, at `t = 1` the second.
- **Text template:** add it to `TEMPLATES` in `editor-ui/src/templates.ts`. The tile plays it with the real text engine. Per-letter animations live in `render-engine/src/letters.ts`.
- **AI model:** add it to `registry.ts` and pin its commit and SHA-256 hashes in `pins.json`. Check its license first.
