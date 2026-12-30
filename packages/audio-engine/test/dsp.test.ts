import { describe, expect, it } from 'vitest';
import { createClip, createMedia, createProject, defaultTransition } from '@ove/shared-types';
import * as D from '../src/dsp';
import { audibleClips, duckRanges, DUCK_GAIN, gainAt } from '../src/gain';

const SR = 16000;
const tone = (f: number, sec: number, a = 0.5) => Float32Array.from({ length: SR * sec }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));
const freq = (x: Float32Array) => { let n = 0; const s = Math.floor(x.length * 0.2), e = Math.floor(x.length * 0.8); for (let i = s + 1; i < e; i++) if (x[i - 1]! < 0 && x[i]! >= 0) n++; return (n * SR) / (e - s); };
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
let seed = 7;
const noise = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };

describe('dsp', () => {
  it('fft inverts', () => {
    const re = Float32Array.from({ length: 64 }, noise), im = new Float32Array(64), o = re.slice();
    D.fft(re, im); D.fft(re, im, true);
    re.forEach((v, i) => expect(v).toBeCloseTo(o[i]!, 4));
  });
  it.each([0.5, 1.5, 2])('stretches x%s keeping pitch and level', (r) => {
    const [y] = D.timeStretch([tone(440, 2)], r, SR);
    expect(y!.length).toBe(SR * 2 * r);
    expect(Math.abs(freq(y!) - 440)).toBeLessThan(6);
    expect(rms(y!.subarray(2000, -2000))).toBeCloseTo(0.3535, 1);
  });
  it('shifts pitch an octave keeping length', () => {
    const [y] = D.pitchShift([tone(440, 2)], 12, SR);
    expect(y!.length).toBe(SR * 2);
    expect(Math.abs(freq(y!) - 880)).toBeLessThan(12);
  });
  it('reduces steady noise and keeps speech-like bursts', () => {
    const x = tone(600, 4).map((v, i) => (Math.floor(i / SR) % 2 ? v : 0) + noise() * 0.03), [y] = D.reduceNoise([x], 1);
    expect(rms(y!.subarray(3000, SR - 3000))).toBeLessThan(rms(x.subarray(3000, SR - 3000)) * 0.35);
    expect(rms(y!.subarray(SR + 3000, 2 * SR - 3000))).toBeGreaterThan(0.3);
  });
  it('finds tempo and beat phase', () => {
    const x = new Float32Array(SR * 12), period = 60 / 128;
    for (let t = 0.2; t < 11.9; t += period) for (let i = 0; i < 800; i++) x[Math.round(t * SR) + i] = Math.exp(-i / 150) * Math.sin(i * 0.05);
    const r = D.detectBeats(x, SR);
    expect(Math.abs(r.bpm - 128)).toBeLessThan(1.5);
    expect(Math.abs(((r.beats[5]! - 0.2 + period / 2) % period) - period / 2)).toBeLessThan(0.04);
    expect(D.detectBeats(new Float32Array(SR * 5), SR).beats).toEqual([]);
  });
  it('finds the offset between two recordings', () => {
    const a = new Float32Array(SR * 6);
    for (const t of [0.5, 1.3, 2.9, 3.4, 5.1]) for (let i = 0; i < 1500; i++) a[Math.round(t * SR) + i] = noise() * Math.exp(-i / 400);
    expect(D.findOffset(a, a.slice(SR * 1.25), SR)).toBeCloseTo(1.25, 1);
  });
  it('limits without touching normal levels, writes a valid WAV header', () => {
    const x = Float32Array.from([0.5, 3, -3]);
    D.softLimit(x);
    expect(x[0]).toBe(0.5);
    expect(Math.max(...x.map(Math.abs))).toBeLessThanOrEqual(1);
    const w = D.encodeWav([x], 48000);
    expect(new TextDecoder().decode(w.subarray(0, 4))).toBe('RIFF');
    expect(w.length).toBe(50);
  });
});

describe('gain', () => {
  const setup = () => {
    const p = createProject('g');
    p.media.m = { ...createMedia({ kind: 'audio', name: 'm', locator: 'm' }), id: 'm', durationUs: 1e8, hasAudio: true };
    const t = p.tracks[2]!, a = createClip({ kind: 'audio', start: 0, duration: 60, mediaId: 'm' }), b = createClip({ kind: 'audio', start: 60, duration: 60, mediaId: 'm' });
    t.clips.push(a, b);
    return { p, t, a, b };
  };
  it('fades, and crossfades at constant power', () => {
    const { p, a, b } = setup();
    a.audio.fadeIn = 30;
    expect(gainAt(p, audibleClips(p)[0]!, 15, [])).toBeCloseTo(0.5);
    b.transitionIn = defaultTransition('dissolve', 20);
    const [x, y] = audibleClips(p);
    for (const f of [50, 55, 60, 69]) expect(gainAt(p, x!, f, []) ** 2 + gainAt(p, y!, f, []) ** 2).toBeCloseTo(1);
  });
  it('ducks music under a voice track and ignores muted tracks', () => {
    const { p, a } = setup();
    a.audio.duck = true;
    const v = structuredClone(p.tracks[2]!);
    Object.assign(v, { id: 'v', duckSource: true, clips: [createClip({ kind: 'audio', start: 30, duration: 10, mediaId: 'm' })] });
    p.tracks.push(v);
    expect(gainAt(p, audibleClips(p)[0]!, 35, duckRanges(p))).toBeCloseTo(DUCK_GAIN);
    expect(gainAt(p, audibleClips(p)[0]!, 5, duckRanges(p))).toBe(1);
    v.muted = true;
    expect(duckRanges(p)).toEqual([]);
    expect(audibleClips(p)).toHaveLength(2);
  });
});
it('stretched audio starts without a click', () => {
  const [y] = D.timeStretch([tone(440, 1)], 1.25, SR), slope = (0.5 * 2 * Math.PI * 440) / SR;
  for (let i = 1; i < 2000; i++) expect(Math.abs(y![i]! - y![i - 1]!)).toBeLessThan(slope * 1.5);
});
