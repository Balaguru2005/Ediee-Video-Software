import { AutoModel, AutoProcessor, AutoTokenizer, env, pipeline, RawImage, Tensor } from '@huggingface/transformers';
import mjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { phonemize } from 'phonemizer';
import { splitNarration, spreadText, voicedSpans, type Segment } from './cues';
import { MODEL_CACHE } from './manager';
import { getModel, modelFiles, MODELS } from './registry';
import type { Detection } from './track';

/*
 * This worker cannot reach the network: the runtime is bundled with the app and
 * every model request is answered from the verified local cache or refused.
 */
const known = new Map<string, string>();
for (const m of MODELS) for (const f of modelFiles(m)) known.set(`${m.repo}/${f.path}`, f.url);
env.allowLocalModels = false;
env.useBrowserCache = false;
env.useWasmCache = false;
(env as { fetch: unknown }).fetch = async (input: string | URL | Request) => {
  const url = String(input instanceof Request ? input.url : input), m = /huggingface\.co\/([^/]+\/[^/]+)\/resolve\/[^/]+\/(.+?)(\?.*)?$/.exec(url), pinned = m && known.get(`${m[1]}/${decodeURIComponent(m[2]!)}`);
  return (pinned && (await (await caches.open(MODEL_CACHE)).match(pinned))) || new Response('Not installed', { status: 404 });
};
const wasm = env.backends.onnx.wasm!;
wasm.wasmPaths = { mjs: new URL(mjsUrl, self.location.href).href, wasm: new URL(wasmUrl, self.location.href).href };
wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, Math.floor(navigator.hardwareConcurrency / 2))) : 1;

const loaded = new Map<string, Promise<unknown>>();
const once = <T>(key: string, make: () => Promise<T>): Promise<T> => {
  if (!loaded.has(key)) { const p = make(); loaded.set(key, p); p.catch(() => loaded.delete(key)); }
  return loaded.get(key) as Promise<T>;
};
let gpuMatte: 'unknown' | 'right' | 'wrong' = 'unknown';
const Q8 = { dtype: 'q8', device: 'wasm' } as const;
type Progress = (f: number) => void;
const rgb = (d: ImageData) => new RawImage(new Uint8ClampedArray(d.data), d.width, d.height, 4).rgb();

const ops = {
  async transcribe(model: string, audio: Float32Array, language: string, _p: Progress): Promise<Segment[]> {
    const info = getModel(model), asr = await once(model, () => pipeline('automatic-speech-recognition', info.repo, Q8)), out: Segment[] = [], RATE = 16000;
    // Tamil takes many more tokens per second, and a full window of fast speech would be cut off.
    const WINDOW = (info.language ? 20 : 28) * RATE;
    // Windows are cut at the quietest point near their end so words are not split.
    for (let at = 0; at < audio.length; ) {
      let end = Math.min(audio.length, at + WINDOW);
      if (end < audio.length) { let best = Infinity, cut = end; for (let i = end - 6 * RATE; i < end; i += 800) { let e = 0; for (let j = i; j < i + 1600 && j < audio.length; j++) e += audio[j]! ** 2; if (e < best) { best = e; cut = i + 800; } } end = cut; }
      const part = audio.subarray(at, end), peak = part.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      if (peak > 0.005 && info.language) {
        // This model was trained without times and makes them up, so they come from the sound instead.
        const spans = voicedSpans(part, RATE);
        if (spans.length) {
          const r = (await asr(part, { language: info.language, task: 'transcribe' } as never)) as { text?: string };
          for (const s of spreadText(r.text ?? '', spans)) out.push({ start: at / RATE + s.start, end: at / RATE + s.end, text: s.text });
        }
      } else if (peak > 0.005) {
        const r = (await asr(part, { return_timestamps: true, ...(language ? { language, task: 'transcribe' } : {}) } as never)) as { chunks?: { timestamp: [number, number | null]; text: string }[] };
        for (const c of r.chunks ?? []) { const s = at / RATE + c.timestamp[0], e = Math.min(end / RATE, at / RATE + (c.timestamp[1] ?? part.length / RATE)); if (c.text.trim() && e > s) out.push({ start: s, end: e, text: c.text.trim() }); }
      }
      at = end;
      _p(at / audio.length);
    }
    return out;
  },
  async matte(gpu: boolean, image: ImageData): Promise<{ alpha: Uint8Array; width: number; height: number }> {
    const repo = getModel('modnet').repo, proc = await once('modnet:proc', () => AutoProcessor.from_pretrained(repo)), { pixel_values } = await proc(rgb(image));
    const run = async (device: 'webgpu' | 'wasm') => {
      const model = await once(`modnet:${device}`, () => AutoModel.from_pretrained(repo, { dtype: 'fp16', device })), { output } = await model({ input: pixel_values }), [, , height, width] = output.dims as number[];
      return { alpha: Uint8Array.from(output.data as Float32Array, (v) => Math.max(0, Math.min(255, v * 255))), width: width!, height: height! };
    };
    if (!gpu || gpuMatte === 'wrong') return run('wasm');
    if (gpuMatte === 'right') return run('webgpu');
    // Some graphics drivers compute this model wrongly without an error, so the CPU's answer is used until the GPU matches it on a picture with a person.
    const cpu = await run('wasm'), fast = await run('webgpu').catch(() => null);
    if (!fast) gpuMatte = 'wrong';
    else {
      let off = 0, seen = 0;
      cpu.alpha.forEach((v, i) => { off += Math.abs(v - fast.alpha[i]!); seen += v; });
      const n = cpu.alpha.length * 255;
      if (off / n > 0.01) gpuMatte = 'wrong'; else if (seen / n > 0.05) gpuMatte = 'right';
    }
    return cpu;
  },
  /** `edge` is the short side the model sees: cost grows steeply with it, and small objects need more. */
  async detect(image: ImageData, edge: number): Promise<Detection[]> {
    const det = await once('yolos', () => pipeline('object-detection', getModel('yolos-tiny').repo, Q8));
    (det.processor.image_processor as unknown as { size: object }).size = { shortest_edge: edge, longest_edge: Math.round(edge * 2.6) };
    const r = (await det(rgb(image), { threshold: 0.4, percentage: true })) as unknown as { label: string; score: number; box: { xmin: number; ymin: number; xmax: number; ymax: number } }[];
    return r.map(({ label, score, box: b }) => ({ label, score, box: { x: b.xmin, y: b.ymin, w: b.xmax - b.xmin, h: b.ymax - b.ymin } }));
  },
  async speak(text: string, voice: string, speed: number, p: Progress): Promise<{ audio: Float32Array; rate: number }> {
    const info = getModel('kokoro'), [model, tok] = await once('kokoro', () => Promise.all([AutoModel.from_pretrained(info.repo, { ...Q8, model_type: 'style_text_to_speech_2' } as never), AutoTokenizer.from_pretrained(info.repo)]));
    const style = await once(`voice:${voice}`, async () => { const u = known.get(`${info.repo}/voices/${voice}.bin`), r = u && (await (await caches.open(MODEL_CACHE)).match(u)); if (!r) throw new Error('This voice is not installed.'); return new Float32Array(await r.arrayBuffer()); });
    const parts = splitNarration(text), chunks: Float32Array[] = [];
    for (const [i, s] of parts.entries()) {
      const { input_ids } = tok(await toPhonemes(s, voice[0] === 'b' ? 'en' : 'en-us'), { truncation: true }), at = 256 * Math.min(Math.max((input_ids.dims.at(-1) as number) - 2, 0), 509);
      const { waveform } = await model({ input_ids, style: new Tensor('float32', style.slice(at, at + 256), [1, 256]), speed: new Tensor('float32', [speed], [1]) });
      chunks.push(waveform.data as Float32Array, new Float32Array(24000 * 0.12));
      p((i + 1) / parts.length);
    }
    const audio = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
    let o = 0;
    for (const c of chunks) { audio.set(c, o); o += c.length; }
    return { audio, rate: 24000 };
  },
  /** Works in overlapping tiles so memory stays bounded; seams are hidden in the overlap. */
  async upscale(image: ImageData, p: Progress): Promise<ImageData> {
    const repo = getModel('swin2sr').repo, [model, proc] = await once('swin2sr', () => Promise.all([AutoModel.from_pretrained(repo, Q8), AutoProcessor.from_pretrained(repo)])), { width: W, height: H } = image, out = new ImageData(W * 2, H * 2), T = 128, PAD = 8, S = T - PAD * 2, cols = Math.ceil(W / S), rows = Math.ceil(H / S);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x0 = c * S - PAD, y0 = r * S - PAD, tile = new Uint8ClampedArray(T * T * 3);
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const s = (Math.min(H - 1, Math.max(0, y0 + y)) * W + Math.min(W - 1, Math.max(0, x0 + x))) * 4; for (let k = 0; k < 3; k++) tile[(y * T + x) * 3 + k] = image.data[s + k]!; }
      const { reconstruction: q } = await model(await proc(new RawImage(tile, T, T, 3))), data = q.data as Float32Array, qw = q.dims[3] as number, plane = qw * (q.dims[2] as number);
      for (let y = 0; y < S * 2; y++) for (let x = 0; x < S * 2; x++) {
        const dx = c * S * 2 + x, dy = r * S * 2 + y;
        if (dx >= W * 2 || dy >= H * 2) continue;
        const s = (y + PAD * 2) * qw + x + PAD * 2, d = (dy * W * 2 + dx) * 4;
        for (let k = 0; k < 3; k++) out.data[d + k] = data[s + k * plane]! * 255;
        out.data[d + 3] = image.data[((dy >> 1) * W + (dx >> 1)) * 4 + 3]!;
      }
      p((r * cols + c + 1) / (rows * cols));
    }
    return out;
  },
};

/** espeak phonemes adjusted to Kokoro's symbol set; punctuation is kept because it shapes the intonation. */
async function toPhonemes(text: string, lang: string): Promise<string> {
  const parts = text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').split(/(\s*[;:,.!?…—"()]+\s*)/);
  const ps = await Promise.all(parts.map(async (s) => (!s.trim() || /^[\s;:,.!?…—"()]+$/.test(s) ? s : (await phonemize(s, lang)).join(' '))));
  const r = ps.join('').replace(/ʲ/g, 'j').replace(/r/g, 'ɹ').replace(/x/g, 'k').replace(/ɬ/g, 'l').replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, ' ').replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g, 'z');
  return (lang === 'en-us' ? r.replace(/(?<=nˈaɪn)ti(?!ː)/g, 'di') : r).trim();
}
export type AiOps = typeof ops;

self.onmessage = async (e: MessageEvent<{ id: number; op: keyof AiOps; args: unknown[] }>) => {
  const { id, op, args } = e.data;
  try {
    const result = await (ops[op] as (...a: unknown[]) => Promise<unknown>)(...args, (progress: number) => self.postMessage({ id, progress }));
    self.postMessage({ id, result });
  } catch (x) {
    console.warn(x);
    self.postMessage({ id, error: String((x as Error)?.message ?? x) });
  }
};
