# Licenses

The project is **GPL-3.0-or-later** (see `LICENSE`).

Why: it is OSI-approved, and it is compatible with every dependency below, including FFmpeg builds with x264 and x265, and eSpeak NG. A permissive license would have ruled those out.

## Runtime dependencies

| Component | License |
| --- | --- |
| React, Zustand, Immer, Zod, Framer Motion, React Router, Tailwind CSS, ONNX Runtime | MIT |
| Lucide, idb | ISC |
| Anek Tamil font (interface text, bundled) | OFL-1.1 |
| Mediabunny | MPL-2.0 |
| Transformers.js, phonemizer | Apache-2.0 |
| eSpeak NG (compiled inside phonemizer) | GPL-3.0-or-later |
| Tauri | MIT or Apache-2.0 |

`sharp` (whose Windows binary includes LGPL code) and `onnxruntime-node` are installed by Transformers.js for Node only. They are not part of the built apps.

## AI models

Whisper Tiny, Base and Small; Whisper Tamil Small (fine-tuned by the Speech Lab, IIT Madras; ONNX conversion by Sathasivam16); MODNet; YOLOS Tiny; Kokoro 82M and its synthetic voices; and Swin2SR are all published as Apache-2.0. Models are downloaded by the user, not shipped.

## Bundled data

`packages/ai-engine/src/loanwords.json` lists English words heard in everyday Tamil. Which words are listed comes from [Tanglish-Corpus-185k](https://huggingface.co/datasets/vishnu-n/Tanglish-Corpus-185k) by vishnu-n (CC BY 4.0, changed: only word counts were used), their sounds from CMUdict (BSD), and the check that they are English from the ENABLE word list (public domain).

## Before distributing

- FFmpeg is not bundled. If you bundle it, ship its license and source offer.
- H.264, H.265 and AAC may need patent licenses in some countries. The web app uses the browser's own encoders. Get legal advice before a commercial release.
- Effects, filters, stickers, transitions, presets and icons in this repository are original. Do not add assets from other editors without a license that allows redistribution under this project's terms. The only bundled font is Anek Tamil, under the SIL Open Font License. The camera photo on the first page (`packages/editor-ui/src/assets/opening.webp`), also used for the sample tiles (`sample*.webp` beside it), was supplied by the project owner; record its source and license here before distributing. It shows a camera maker's name, which is a trademark. No music or other stock media are included.
