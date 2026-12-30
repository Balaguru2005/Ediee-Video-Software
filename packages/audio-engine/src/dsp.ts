/** Pure signal processing. No Web Audio here, so it runs in workers and in tests. */

/** In-place radix-2 FFT. */
export function fft(re: Float32Array, im: Float32Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len, half = len >> 1;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const j = i + half;
        const xr = re[j]! * wr - im[j]! * wi, xi = re[j]! * wi + im[j]! * wr;
        re[j] = re[i]! - xr; im[j] = im[i]! - xi;
        re[i] = re[i]! + xr; im[i] = im[i]! + xi;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] = re[i]! / n; im[i] = im[i]! / n; }
}

const hann = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));

/** Changes duration by `ratio` (2 = twice as long) without changing pitch (WSOLA). `map` bends time: output share to input share. */
export function timeStretch(channels: Float32Array[], ratio: number, sampleRate: number, map?: (x: number) => number): Float32Array[] {
  const inLen = channels[0]?.length ?? 0, outLen = Math.round(inLen * ratio);
  if ((!map && Math.abs(ratio - 1) < 1e-6) || inLen < 2048) return channels.map((c) => resampleTo(c, outLen));
  const N = Math.max(512, Math.round(sampleRate * 0.04) & ~1), H = N >> 1, S = Math.round(sampleRate * 0.01), w = hann(N);
  const mono = new Float32Array(inLen);
  for (const c of channels) for (let i = 0; i < inLen; i++) mono[i] = mono[i]! + c[i]! / channels.length;
  const out = channels.map(() => new Float32Array(outLen + N)), norm = new Float32Array(outLen + N);
  let prev = 0;
  for (let o = 0; o < outLen; o += H) {
    const ideal = Math.round(map ? map(o / outLen) * inLen : o / ratio);
    let best = Math.min(ideal, Math.max(0, inLen - N));
    if (o > 0) {
      const ref = prev + H;
      let score = -Infinity;
      for (let cand = Math.max(0, ideal - S); cand <= Math.min(inLen - N, ideal + S); cand += 4) {
        let dot = 0, e = 1e-6;
        for (let i = 0; i < H; i += 4) { const a = mono[cand + i]!, b = mono[ref + i] ?? 0; dot += a * b; e += a * a; }
        const sc = dot / Math.sqrt(e);
        if (sc > score) { score = sc; best = cand; }
      }
    }
    for (let i = 0; i < N; i++) {
      // Nothing overlaps the first half window, so it plays at full level instead of fading in.
      const g = o === 0 && i < H ? 1 : w[i]!;
      norm[o + i] = norm[o + i]! + g;
      for (let c = 0; c < channels.length; c++) out[c]![o + i] = out[c]![o + i]! + (channels[c]![best + i] ?? 0) * g;
    }
    prev = best;
  }
  return out.map((c) => { for (let i = 0; i < outLen; i++) if (norm[i]! > 1e-4) c[i] = c[i]! / norm[i]!; return c.slice(0, outLen); });
}

export function resampleTo(c: Float32Array, outLen: number): Float32Array {
  if (outLen === c.length) return c.slice();
  const out = new Float32Array(outLen), k = c.length / outLen;
  for (let i = 0; i < outLen; i++) { const x = i * k, j = Math.floor(x), f = x - j; out[i] = c[j]! * (1 - f) + (c[Math.min(j + 1, c.length - 1)] ?? 0) * f; }
  return out;
}

/** Shifts pitch by semitones, keeping duration. */
export function pitchShift(ch: Float32Array[], semitones: number, sampleRate: number): Float32Array[] {
  const len = ch[0]?.length ?? 0;
  return semitones === 0 ? ch : timeStretch(ch, 2 ** (semitones / 12), sampleRate).map((c) => resampleTo(c, len));
}

/** Spectral gating against a per-frequency noise floor estimated from the quietest 15% of frames. */
export function reduceNoise(ch: Float32Array[], amount: number): Float32Array[] {
  const N = 1024, H = 256, w = hann(N);
  return ch.map((x) => {
    if (amount <= 0 || x.length < N * 2) return x;
    const frames = Math.ceil((x.length + N) / H), bins = N / 2 + 1, step = Math.max(1, Math.floor(frames / 400));
    const mags: number[][] = Array.from({ length: bins }, () => []);
    const re = new Float32Array(N), im = new Float32Array(N);
    const load = (f: number) => { im.fill(0); for (let i = 0; i < N; i++) re[i] = (x[f * H - N + H + i] ?? 0) * w[i]!; fft(re, im); };
    for (let f = 4; f < frames - 4; f += step) { load(f); for (let b = 0; b < bins; b++) mags[b]!.push(Math.hypot(re[b]!, im[b]!)); }
    const noise = mags.map((m) => m.sort((a, b) => a - b)[Math.floor(m.length * 0.15)] ?? 0);
    const out = new Float32Array(x.length), gain = new Float32Array(bins).fill(1), floor = 1 - 0.95 * amount;
    for (let f = 0; f < frames; f++) {
      load(f);
      for (let b = 0; b < bins; b++) {
        const g = Math.max(floor, 1 - (noise[b]! * (1 + 1.5 * amount)) / (Math.hypot(re[b]!, im[b]!) + 1e-9));
        gain[b] = g > gain[b]! ? g * 0.6 + gain[b]! * 0.4 : g * 0.2 + gain[b]! * 0.8;
        re[b] = re[b]! * gain[b]!; im[b] = im[b]! * gain[b]!;
        if (b > 0 && b < N / 2) { re[N - b] = re[b]!; im[N - b] = -im[b]!; }
      }
      fft(re, im, true);
      for (let i = 0; i < N; i++) { const at = f * H - N + H + i; if (at >= 0 && at < out.length) out[at] = out[at]! + (re[i]! * w[i]!) / 1.5; }
    }
    return out;
  });
}

function onsetEnvelope(x: Float32Array, hop: number): Float32Array {
  const n = Math.floor(x.length / hop), e = new Float32Array(n), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < hop; j++) s += x[i * hop + j]! ** 2; e[i] = Math.log1p((s / hop) * 1000); }
  for (let i = 1; i < n; i++) o[i] = Math.max(0, e[i]! - e[i - 1]!);
  return o;
}

/** Estimates tempo (60-180 BPM) and returns a regular beat grid in seconds. */
export function detectBeats(x: Float32Array, sampleRate: number): { bpm: number; beats: number[] } {
  const hop = Math.round(sampleRate / 100), rate = sampleRate / hop, o = onsetEnvelope(x, hop);
  if (o.length < rate * 2 || o.every((v) => v < 1e-4)) return { bpm: 0, beats: [] };
  const ac = (lag: number) => { let s = 0; for (let i = lag; i < o.length; i++) s += o[i]! * (o[i - lag]! * 0.6 + Math.max(o[i - lag - 1] ?? 0, o[i - lag + 1] ?? 0) * 0.4); return s / (o.length - lag); };
  let best = 0, score = -1;
  for (let lag = Math.floor(rate / 3); lag <= Math.ceil(rate); lag++) {
    const s = ac(lag) * Math.exp(-0.5 * (Math.log2((60 * rate) / lag / 120) / 0.9) ** 2);
    if (s > score) { score = s; best = lag; }
  }
  // Refine the period and phase together against the whole track.
  let period = best, phase = 0, top = -1;
  for (let p = best - 0.6; p <= best + 0.6; p += 0.02) for (let ph = 0; ph < p; ph += 1) {
    let s = 0, n = 0;
    for (let t = ph; t < o.length; t += p) { const i = Math.round(t); s += Math.max(o[i] ?? 0, 0.7 * (o[i - 1] ?? 0), 0.7 * (o[i + 1] ?? 0)); n++; }
    if (s / n > top) { top = s / n; period = p; phase = ph; }
  }
  const beats: number[] = [];
  for (let t = phase; t < o.length; t += period) beats.push(t / rate);
  return { bpm: Math.round(((60 * rate) / period) * 10) / 10, beats };
}

/** Seconds to add to b's position so that it lines up with a, by loudness correlation. */
export function findOffset(a: Float32Array, b: Float32Array, sampleRate: number): number {
  const hop = Math.round(sampleRate / 200), ea = onsetEnvelope(a, hop), eb = onsetEnvelope(b, hop);
  let n = 1;
  while (n < ea.length + eb.length) n <<= 1;
  const pad = (e: Float32Array) => { const r = new Float32Array(n); r.set(e); return r; };
  const ar = pad(ea), ai = new Float32Array(n), br = pad(eb), bi = new Float32Array(n);
  fft(ar, ai); fft(br, bi);
  for (let i = 0; i < n; i++) { const r = ar[i]! * br[i]! + ai[i]! * bi[i]!, m = ai[i]! * br[i]! - ar[i]! * bi[i]!; ar[i] = r; ai[i] = m; }
  fft(ar, ai, true);
  let best = 0;
  for (let i = 1; i < n; i++) if (ar[i]! > ar[best]!) best = i;
  return ((best > n / 2 ? best - n : best) * hop) / sampleRate;
}

/** Transparent below 0.9, then a smooth knee that never exceeds 1. Stateless, so chunk seams are inaudible. */
export function softLimit(c: Float32Array) {
  for (let i = 0; i < c.length; i++) { const v = c[i]!, a = Math.abs(v); if (a > 0.9) c[i] = Math.sign(v) * (0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1)); }
}

export function encodeWav(channels: Float32Array[], sampleRate: number): Uint8Array<ArrayBuffer> {
  const nc = channels.length, n = channels[0]?.length ?? 0, bytes = n * nc * 2, v = new DataView(new ArrayBuffer(44 + bytes));
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, bytes, true);
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < nc; c++, o += 2) { const s = Math.max(-1, Math.min(1, channels[c]![i]!)); v.setInt16(o, Math.round(s < 0 ? s * 32768 : s * 32767), true); }
  return new Uint8Array(v.buffer);
}

export const toMono = (ch: Float32Array[]): Float32Array => {
  if (ch.length === 1) return ch[0]!;
  return Float32Array.from({ length: ch[0]?.length ?? 0 }, (_, i) => ch.reduce((s, c) => s + c[i]!, 0) / ch.length);
};
