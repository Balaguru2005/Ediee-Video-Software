import { expect, it } from 'vitest';
import { estimateShift, PeakBuilder, SceneDetector, Stabilizer, type GrayFrame } from '../src';

const W = 128, H = 72;
const scene = (ox: number, oy: number, t = 0, k = 0): GrayFrame => ({
  timeUs: t, width: W, height: H,
  data: Float32Array.from({ length: W * H }, (_, i) => { const x = (i % W) + ox, y = Math.floor(i / W) + oy; return 128 + 60 * Math.sin(x * 0.21 + k) * Math.cos(y * 0.17) + 40 * Math.sin(x * 0.06 - y * 0.09 + k * 3) - k * 25; }),
});
it('measures camera shift with sub-pixel accuracy', () => {
  for (const [dx, dy] of [[4, -3], [-7, 2], [1.5, 0.5]] as const) {
    const [x, y] = estimateShift(scene(0, 0), scene(-dx, -dy));
    expect(Math.abs(x - dx)).toBeLessThan(0.35);
    expect(Math.abs(y - dy)).toBeLessThan(0.35);
  }
});
it('stabilizing removes most of the jitter', () => {
  const s = new Stabilizer(), jitter = Array.from({ length: 40 }, (_, i) => (i % 2 ? 3 : -3));
  jitter.forEach((j, i) => s.add(scene(-j, 0, i * 33333)));
  const r = s.result(8), left = r.samples.slice(5, 35).map((q, i) => jitter[i + 5]! - q[1] * W);
  expect(Math.max(...left) - Math.min(...left)).toBeLessThan(6 * 0.3); // input swings 6 px
  expect(r.zoom).toBeGreaterThan(1);
});
it('finds cuts and ignores steady motion', () => {
  const d = new SceneDetector();
  for (let i = 0; i < 60; i++) d.add(scene(i, 0, i * 1e5, i >= 30 ? 2 : 0));
  expect(d.cuts()).toEqual([3e6]);
});
it('peaks do not depend on chunk size', () => {
  const x = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 9) * (i / 4800)), a = new PeakBuilder(), b = new PeakBuilder();
  a.add([x], 48000, 0);
  for (let i = 0; i < 4800; i += 700) b.add([x.subarray(i, i + 700)], 48000, i / 48000);
  expect(b.peaks).toEqual(a.peaks);
});
