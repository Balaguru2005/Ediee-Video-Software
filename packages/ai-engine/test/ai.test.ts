import { expect, it } from 'vitest';
import { downloadSize, MODELS, modelFiles, ObjectTracker, simplify, smooth, splitNarration, toCues, type Detection } from '../src';

it('every model is pinned to a commit, with hashes on its weights', () => {
  for (const m of MODELS) {
    const f = modelFiles(m);
    expect(f.some((x) => x.path.endsWith('.onnx'))).toBe(true);
    for (const x of f) { expect(x.url).toMatch(/\/resolve\/[0-9a-f]{40}\//); if (/onnx$|bin$/.test(x.path)) expect(x.sha256).toMatch(/^[0-9a-f]{64}$/); }
    expect(downloadSize(m)).toBeGreaterThan(1e6);
    expect(m.license).toBe('Apache-2.0');
  }
});
it('splits long speech into cues without losing words or time', () => {
  const text = 'This is one long sentence that keeps going well past what fits on two lines of a subtitle. Then another one.', c = toCues([{ start: 1, end: 9, text }]);
  expect(c.map((x) => x.text).join(' ')).toBe(text);
  expect(c.every((x) => x.text.length <= 84)).toBe(true);
  expect([c[0]!.start, c.at(-1)!.end]).toEqual([1, 9]);
});
it('splits narration within the limit and keeps every word', () => {
  const t = `${'word '.repeat(150)}end. Short one! And a last?`, p = splitNarration(t);
  expect(p.every((x) => x.length <= 280)).toBe(true);
  expect(p.join(' ').split(' ')).toEqual(t.split(' '));
});
it('follows the right object through a crossing and a gap', () => {
  const d = (x: number): Detection => ({ label: 'person', score: 0.9, box: { x, y: 0.4, w: 0.1, h: 0.3 } }), t = new ObjectTracker('person', d(0.1).box);
  for (let i = 0; i <= 20; i++) t.add(i * 1e5, i === 7 ? [] : [d(0.1 + i * 0.03), d(0.75 - i * 0.03), { ...d(0.1), label: 'dog' }]);
  expect(t.points.at(-1)!.box.x).toBeCloseTo(0.7, 5);
});
it('ignores a merged box but accepts a lasting size change', () => {
  const d = (x: number, w: number): Detection => ({ label: 'cat', score: 0.8, box: { x, y: 0.2, w, h: 0.5 } }), t = new ObjectTracker('cat', d(0, 0.25).box);
  for (let i = 0; i < 12; i++) t.add(i * 1e5, [i >= 9 ? d(i * 0.03, 0.55) : d(i * 0.03, 0.25)]);
  const mid = (b: { x: number; w: number }) => b.x + b.w / 2;
  expect(mid(t.points.at(-1)!.box)).toBeCloseTo(11 * 0.03 + 0.125, 2);
  for (let i = 12; i < 20; i++) t.add(i * 1e5, [d(i * 0.03, 0.55)]);
  expect(t.points.at(-1)!.box.w).toBe(0.55);
});
it('smooths, and simplifies straight motion to its ends', () => {
  const line = Array.from({ length: 20 }, (_, t) => ({ t, v: t * 2 }));
  expect(simplify(line, 0.01)).toHaveLength(2);
  const z = line.map((p, i) => ({ t: p.t, v: i % 2 })), s = smooth(z, 3).slice(5, 15).map((p) => p.v);
  expect(Math.max(...s) - Math.min(...s)).toBeLessThan(0.1);
});
