import { expect, it } from 'vitest';
import { createClip } from '@ove/shared-types';
import { ANIMATION_PRESETS, cubicBezier, presetKeyframes, sampleKeyframes, valueAt } from '../src';

it('matches known CSS ease values', () => {
  expect(cubicBezier(0.25, 0.1, 0.25, 1, 0.5)).toBeCloseTo(0.8024, 3);
  expect(cubicBezier(0.42, 0, 0.58, 1, 0.5)).toBeCloseTo(0.5, 5);
  expect(cubicBezier(0, 0, 1, 1, 0.3)).toBeCloseTo(0.3, 5);
});
it('interpolates linear, hold and clamps outside', () => {
  const k = [{ frame: 0, value: 0, easing: 'linear' as const }, { frame: 10, value: 10, easing: 'hold' as const }, { frame: 20, value: 50, easing: 'linear' as const }];
  expect([-5, 5, 15, 20, 99].map((f) => sampleKeyframes(k, f, 1))).toEqual([0, 5, 10, 50, 50]);
  expect(sampleKeyframes([], 5, 7)).toBe(7);
});
it('smooth paths still pass through every key', () => {
  const k = [0, 5, 2, 9].map((value, i) => ({ frame: i * 10, value, easing: 'linear' as const }));
  for (const x of k) expect(sampleKeyframes(k, x.frame, 0, true)).toBeCloseTo(x.value, 6);
});
it('presets settle on the clip value', () => {
  const c = createClip({ kind: 'image', start: 0, duration: 60 });
  for (const p of ANIMATION_PRESETS) expect(Object.keys(presetKeyframes(p, c, { width: 100, height: 100 })).length).toBeGreaterThan(0);
  c.keyframes = presetKeyframes('Drop in', c, { width: 100, height: 100 });
  expect(valueAt(c, 'y', 0)).toBe(-100);
  expect(valueAt(c, 'y', 59)).toBe(0);
});
