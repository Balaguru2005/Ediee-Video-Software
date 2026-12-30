import pins from './pins.json' with { type: 'json' };

export type ModelPurpose = 'speech-recognition' | 'background-removal' | 'object-detection' | 'text-to-speech' | 'image-upscale';
export interface ModelInfo {
  id: string;
  name: string;
  purpose: ModelPurpose;
  description: string;
  repo: keyof typeof pins;
  license: string;
  source: string;
  /** Approximate free memory needed while running. */
  memoryMB: number;
  hardware: string;
  /** Set when the model understands only this language. */
  language?: string;
}
const HF = 'https://huggingface.co/';
const m = (id: string, name: string, purpose: ModelPurpose, repo: keyof typeof pins, memoryMB: number, source: string, description: string, hardware = 'Any CPU'): ModelInfo =>
  ({ id, name, purpose, repo, memoryMB, description, hardware, license: 'Apache-2.0', source: HF + source });

/** Every model is permissively licensed and pinned to an exact revision in pins.json. */
export const MODELS: readonly ModelInfo[] = [
  m('whisper-tiny', 'Whisper Tiny', 'speech-recognition', 'onnx-community/whisper-tiny', 500, 'openai/whisper-tiny', 'Fastest speech recognition. Many languages, basic accuracy.'),
  m('whisper-base', 'Whisper Base', 'speech-recognition', 'onnx-community/whisper-base', 800, 'openai/whisper-base', 'Good balance of speed and accuracy.'),
  m('whisper-small', 'Whisper Small', 'speech-recognition', 'onnx-community/whisper-small', 2000, 'openai/whisper-small', 'Most accurate, noticeably slower.'),
  { ...m('whisper-tamil', 'Whisper Tamil', 'speech-recognition', 'Sathasivam16/whisper-tamil-small-ONNX', 1000, 'vasista22/whisper-tamil-small', 'Best for Tamil and Thanglish subtitles. Trained on Tamil speech at IIT Madras.'), language: 'ta' },
  m('modnet', 'MODNet', 'background-removal', 'Xenova/modnet', 700, 'Xenova/modnet', 'Separates people from the background.', 'Any CPU; faster with a WebGPU graphics card'),
  m('yolos-tiny', 'YOLOS Tiny', 'object-detection', 'Xenova/yolos-tiny', 500, 'hustvl/yolos-tiny', 'Finds people, animals, vehicles and everyday objects.'),
  m('kokoro', 'Kokoro 82M', 'text-to-speech', 'onnx-community/Kokoro-82M-v1.0-ONNX', 900, 'hexgrad/Kokoro-82M', 'Natural narration in American and British English.'),
  m('swin2sr', 'Swin2SR 2×', 'image-upscale', 'Xenova/swin2SR-lightweight-x2-64', 900, 'caidas/swin2SR-lightweight-x2-64', 'Doubles image size and restores detail.'),
];
export const getModel = (id: string) => { const x = MODELS.find((q) => q.id === id); if (!x) throw new Error(`Unknown model "${id}".`); return x; };

export interface ModelFile { path: string; size: number; sha256: string | null; url: string }
export function modelFiles(info: ModelInfo): ModelFile[] {
  const pin = pins[info.repo] as unknown as { revision: string; files: [string, number, string | null][] };
  return pin.files.map(([path, size, sha256]) => ({ path, size, sha256, url: `${HF}${info.repo}/resolve/${pin.revision}/${path}` }));
}
export const downloadSize = (i: ModelInfo) => modelFiles(i).reduce((s, f) => s + f.size, 0);

export const VOICES = [['af_heart', 'Heart (US, female)'], ['af_bella', 'Bella (US, female)'], ['am_michael', 'Michael (US, male)'], ['am_fenrir', 'Fenrir (US, male)'], ['bf_emma', 'Emma (UK, female)'], ['bm_george', 'George (UK, male)']] as const;
/** Tamil speech written in English letters, the way people type it. */
export const THANGLISH = 'ta-Latn';
/** The code the speech model knows for a choice in LANGUAGES. */
export const spokenLanguage = (choice: string) => choice.split('-')[0]!;
export const LANGUAGES = [['', 'Detect automatically'], [THANGLISH, 'Thanglish (Tamil in English letters)'], ['en', 'English'], ['hi', 'Hindi'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['it', 'Italian'], ['ru', 'Russian'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'], ['ar', 'Arabic'], ['bn', 'Bengali'], ['ta', 'Tamil'], ['te', 'Telugu'], ['mr', 'Marathi'], ['gu', 'Gujarati'], ['ur', 'Urdu'], ['tr', 'Turkish'], ['id', 'Indonesian'], ['vi', 'Vietnamese'], ['nl', 'Dutch'], ['pl', 'Polish'], ['uk', 'Ukrainian']] as const;
