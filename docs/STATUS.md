# Status and roadmap

"Tested" means an automated test exercises it. "Built" means it is implemented but has no test of its own.

| Phase | State |
| --- | --- |
| 1 Architecture, schema, engines | Tested |
| 2 Dashboard, interface, import | Tested on web |
| 3 Timeline, playback, autosave | Tested on web |
| 4 Audio and preview | Tested on web. Desktop FFmpeg: written, not compiled |
| 5 Effects, transitions, color | Tested: every shader runs, changes the picture, and is neutral at zero |
| 6 Text, subtitles, recording | Tested on web |
| 7 Local AI | Tested with real models (Whisper Tiny and Whisper Tamil; Base and Small share Tiny's code) |
| 8 Export | Tested on web: H.264, H.265, AV1 and VP9 files are decoded and checked |
| 9 Browser storage, offline | Tested on the production build |
| 10 Release | Not started |

## Built, without a dedicated test

Relinking, media folders, LUT import in the interface, custom fonts, preset files, audio synchronization and beat markers in the interface (their algorithms are tested), motion-path handles, project restore, freeing storage, 4K export.

## Not done

- **Desktop:** nothing on the Rust side has been compiled or run.
- **Phones:** the web app is laid out for touch and tested in Chrome's phone emulation, upright and sideways. It has not been tried on a real phone, and there is no app-store build.
- **Thanglish subtitles** were checked on eight read-aloud Tamil sentences (1.7% of characters wrong). Casual speech, music behind the voice and mixed Tamil and English have not been measured. The spelling of English words is a best guess, so read the subtitles before exporting. On the development PC, with nothing else running, 14 s of speech takes about 20 s.
- **Narration** is English only. Subtitles support many languages.
- **Voice enhancement** uses audio filters, not an AI model.
- **Ducking** follows where voice clips are, not whether someone is speaking.
- **Stabilization** corrects shifts, not rotation or rolling shutter.
- **Merging** means joining cut pieces of one source; different clips are merged by exporting.
- **Reframing and tracking** depend on a small detector and can lose fast or tiny objects. On the development PC (8 threads, no GPU use) tracking takes about 0.6 s per analyzed frame, at 6 frames per second of footage.
- **Word-by-word captions** estimate when each word is spoken from its length; they do not use per-word speech timing.
- **Background removal** runs on the graphics card only after its result matches the processor's; some drivers (seen on Intel gen-9) compute the model wrongly.
- **Not started:** motion blur from footage, nested sequences, HDR, multicam, interface translations.

## Risks

| Risk | Handling |
| --- | --- |
| Browser codecs vary; Firefox and Safari are untested | Support is checked before each export and unavailable choices say why |
| Browser storage can be evicted | Warning, persistence request, project file export |
| Very long clips with changed speed or pitch are held in memory | Only the used range is processed; streaming is future work |
| Export runs on the page's thread between frames | Decoding, encoding, DSP and AI are off the thread; moving the compositor to a worker is next |
| Integrated graphics with many effects | Lower preview quality, proxies |
| Codec patents | See LICENSES.md |

## Next

1. Get a desktop build through CI and work through the checklist in DESKTOP.md.
2. Test long, high-resolution and unusual real-world footage.
3. Move export rendering into a worker.
4. Test Firefox and Safari.
5. Choose a name, sign the desktop builds, release.
