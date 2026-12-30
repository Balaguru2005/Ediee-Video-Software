import { expect, it } from 'vitest';
import * as C from '../src/character';
import { timeStretch } from '../src/dsp';

const SR = 16000, tone = (f: number, a = 0.4) => Float32Array.from({ length: SR * 2 }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));
const voiced = (f: number) => { const x = new Float32Array(SR * 2); for (let h = 1; h < 12; h++) tone(f * h, 0.3 / h).forEach((v, i) => { x[i]! += v; }); return x; };
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
/** Strongest repeat rate between 60 and 400 Hz, and how strongly it repeats (0..1). */
const pitch = (x: Float32Array) => { const m = x.subarray(8000, 16000); let best = 0, lag = 1; for (let l = 40; l < 266; l++) { let s = 0; for (let i = 0; i < m.length - l; i++) s += m[i]! * m[i + l]!; if (s > best) { best = s; lag = l; } } return { hz: SR / lag, strength: best / (rms(m) ** 2 * m.length) }; };

it('robot gives every voice the same machine pitch', () => {
  for (const f of [140, 210]) { const x = voiced(f), [y] = C.revoice([x], 'robot', SR), p = pitch(y!); expect(Math.abs(p.hz - 105)).toBeLessThan(5); expect(rms(y!)).toBeCloseTo(rms(x), 3); }
});
it('whisper removes the pitch', () => {
  const x = voiced(180), [y] = C.revoice([x], 'whisper', SR);
  expect(pitch(x).strength).toBeGreaterThan(0.9);
  expect(pitch(y!).strength).toBeLessThan(0.5);
});
it('distortion flattens peaks at the same level; lo-fi and record noise change the sound but stay bounded', () => {
  const x = tone(300), [d] = C.drive([x], 1);
  expect(rms(d!)).toBeCloseTo(rms(x), 3);
  expect(Math.max(...d!) / rms(d!)).toBeLessThan((Math.max(...x) / rms(x)) * 0.85);
  for (const [y] of [C.lofi([x], 1, SR), C.vinyl([x], 1, SR)]) { expect(rms(y!.map((v, i) => v - x[i]!))).toBeGreaterThan(0.004); expect(Math.max(...y!.map(Math.abs))).toBeLessThan(1); }
  expect(C.vinyl([x], 1, SR)[0]).toEqual(C.vinyl([x], 1, SR)[0]);
});
it('loudness brings quiet and loud clips together, ignores pauses, and leaves silence alone', () => {
  const quiet = tone(300, 0.05), pausing = tone(300, 0.6).map((v, i) => (i < SR ? v : 0));
  const a = rms(C.levelTo([quiet], SR)[0]!), b = rms(C.levelTo([pausing], SR)[0]!.subarray(0, SR - 1000));
  expect(Math.abs(20 * Math.log10(a / b))).toBeLessThan(1.5);
  expect(C.levelTo([new Float32Array(SR)], SR)[0]!.every((v) => v === 0)).toBe(true);
});
it('a speed ramp bends time but not pitch', () => {
  const hz = (x: Float32Array) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1]! < 0 && x[i]! >= 0) n++; return (n * SR) / x.length; };
  // Loud only in the second half; with the first half rushed, it starts a quarter of the way in.
  const x = tone(400).map((v, i) => (i < SR ? v * 0.1 : v)), [y] = timeStretch([x], 1, SR, (t) => (t < 0.25 ? t * 2 : 0.5 + ((t - 0.25) * 2) / 3));
  expect(y!.length).toBe(x.length);
  expect(rms(y!.subarray(0, 7000))).toBeLessThan(0.06);
  expect(rms(y!.subarray(9500, 30000))).toBeGreaterThan(0.25);
  expect(Math.abs(hz(y!.subarray(10000, 30000)) - 400)).toBeLessThan(8);
});
