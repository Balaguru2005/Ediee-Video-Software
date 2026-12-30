import { fft } from './dsp';

/** Sound characters applied to a whole clip. Everything is seeded, so preview and export match. */
export interface Character { voice: 'none' | 'robot' | 'whisper'; drive: number; lofi: number; vinyl: number; loudness: boolean }

const random = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };
const power = (ch: Float32Array[]) => ch.reduce((s, c) => s + c.reduce((a, v) => a + v * v, 0) / Math.max(1, c.length), 0) / ch.length;
function matchLevel(out: Float32Array[], like: Float32Array[]) {
  const a = power(out), g = a > 1e-12 ? Math.sqrt(power(like) / a) : 0;
  for (const c of out) for (let i = 0; i < c.length; i++) c[i]! *= g;
  return out;
}

/**
 * Keeps each moment's spectrum but replaces its phase. Aligned phase pulses once per hop, a flat
 * machine pitch; random phase has no pitch at all, which reads as a whisper.
 */
export function revoice(ch: Float32Array[], voice: 'robot' | 'whisper', rate: number): Float32Array[] {
  // Short windows: long ones would resolve the speaker's own harmonics and let their pitch through.
  const n = 2 ** Math.round(Math.log2(rate * (voice === 'robot' ? 0.016 : 0.012))), hop = voice === 'robot' ? Math.round(rate / 105) : n / 4;
  const win = Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)), out = ch.map((c) => new Float32Array(c.length));
  const re = new Float32Array(n), im = new Float32Array(n), rnd = random(11);
  ch.forEach((x, k) => {
    const y = out[k]!;
    for (let at = -n + hop; at < x.length; at += hop) {
      for (let i = 0; i < n; i++) { re[i] = (x[at + i] ?? 0) * win[i]!; im[i] = 0; }
      fft(re, im);
      for (let i = 0; i <= n / 2; i++) {
        const m = Math.hypot(re[i]!, im[i]!), p = voice === 'robot' ? Math.PI * i : i % (n / 2) ? Math.PI * rnd() : 0;
        re[i] = m * Math.cos(p); im[i] = m * Math.sin(p);
        if (i % (n / 2)) { re[n - i] = re[i]!; im[n - i] = -im[i]!; }
      }
      fft(re, im, true);
      for (let i = Math.max(0, -at); i < n && at + i < y.length; i++) y[at + i]! += re[i]! * win[i]!;
    }
  });
  return matchLevel(out, ch);
}

export function drive(ch: Float32Array[], amount: number): Float32Array[] {
  const g = 1 + amount * 24;
  return matchLevel(ch.map((c) => c.map((v) => Math.tanh(v * g))), ch);
}

/** Fewer samples per second and coarser steps, softened a little so it is warm rather than harsh. */
export function lofi(ch: Float32Array[], amount: number, rate: number): Float32Array[] {
  const hold = 1 + (amount * 9 * rate) / 48000, steps = 2 ** (12 - amount * 7), k = 1 - Math.exp((-2 * Math.PI * (12000 - amount * 8000)) / rate);
  return ch.map((c) => {
    const y = new Float32Array(c.length);
    let next = 0, held = 0, low = 0;
    for (let i = 0; i < c.length; i++) { if (i >= next) { held = Math.round(c[i]! * steps) / steps; next += hold; } low += (held - low) * k; y[i] = low; }
    return y;
  });
}

/** Surface hiss, low rumble and random clicks. */
export function vinyl(ch: Float32Array[], amount: number, rate: number): Float32Array[] {
  const len = ch[0]?.length ?? 0, rnd = random(23), noise = new Float32Array(len), fade = Math.exp(-1 / (rate * 0.0007));
  let click = 0, hiss = 0;
  for (let i = 0; i < len; i++) {
    if (Math.abs(rnd()) < 9 / rate) click = rnd() * 0.35;
    click *= fade;
    hiss += (rnd() - hiss) * 0.35;
    noise[i] = (click + hiss * 0.012 + Math.sin((2 * Math.PI * 33 * i) / rate) * 0.008) * amount;
  }
  return ch.map((c) => c.map((v, i) => v + noise[i]!));
}

/** Brings the parts that are not silence to a common level. An RMS estimate, not a certified loudness meter. */
export function levelTo(ch: Float32Array[], rate: number, targetDb = -18): Float32Array[] {
  const size = Math.max(1, Math.round(rate * 0.4)), blocks: number[] = [];
  for (let at = 0; at < (ch[0]?.length ?? 0); at += size) blocks.push(power(ch.map((c) => c.subarray(at, at + size))));
  const mean = (b: number[]) => b.reduce((s, v) => s + v, 0) / Math.max(1, b.length);
  const heard = blocks.filter((b) => b > 1e-7), level = mean(heard.filter((b) => b > mean(heard) * 0.1));
  if (!(level > 0)) return ch;
  const g = Math.min(10, 10 ** (targetDb / 20) / Math.sqrt(level));
  return ch.map((c) => c.map((v) => v * g));
}

export const hasCharacter = (c: Character) => c.voice !== 'none' || c.drive > 0 || c.lofi > 0 || c.vinyl > 0 || c.loudness;
export function applyCharacter(ch: Float32Array[], rate: number, c: Character): Float32Array[] {
  let x = ch;
  if (c.voice !== 'none') x = revoice(x, c.voice, rate);
  if (c.drive > 0) x = drive(x, c.drive);
  if (c.lofi > 0) x = lofi(x, c.lofi, rate);
  if (c.loudness) x = levelTo(x, rate);
  return c.vinyl > 0 ? vinyl(x, c.vinyl, rate) : x;
}
