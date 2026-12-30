export * from './motion';
import type { AnimatableProperty, Clip, Easing, Keyframe } from '@ove/shared-types';

export const EASINGS: Record<string, Easing> = {
  Linear: 'linear',
  Hold: 'hold',
  Ease: { bezier: [0.25, 0.1, 0.25, 1] },
  'Ease in': { bezier: [0.42, 0, 1, 1] },
  'Ease out': { bezier: [0, 0, 0.58, 1] },
  'Ease in-out': { bezier: [0.42, 0, 0.58, 1] },
  Overshoot: { bezier: [0.34, 1.56, 0.64, 1] },
};

/** CSS-style cubic bezier: solves x(t)=p by bisection-safeguarded Newton, returns y(t). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number, p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const f = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1, t = p;
  for (let i = 0; i < 40; i++) {
    const x = f(x1, x2, t) - p;
    if (Math.abs(x) < 1e-7) break;
    if (x > 0) hi = t; else lo = t;
    const d = 3 * x1 * (1 - t) * (1 - 3 * t) + 3 * x2 * t * (2 - 3 * t) + 3 * t * t;
    const n = t - x / d;
    t = d > 1e-6 && n > lo && n < hi ? n : (lo + hi) / 2;
  }
  return f(y1, y2, t);
}

export function applyEasing(e: Easing, p: number): number {
  if (e === 'linear') return Math.min(1, Math.max(0, p));
  if (e === 'hold') return p >= 1 ? 1 : 0;
  return cubicBezier(...e.bezier, p);
}

/** `frame` is clip-relative. A keyframe's easing governs the segment that starts at it. */
export function sampleKeyframes(keys: readonly Keyframe[] | undefined, frame: number, fallback: number, smooth = false): number {
  if (!keys?.length) return fallback;
  if (frame <= keys[0]!.frame) return keys[0]!.value;
  if (frame >= keys.at(-1)!.frame) return keys.at(-1)!.value;
  let i = 0;
  while (keys[i + 1]!.frame <= frame) i++;
  const a = keys[i]!, b = keys[i + 1]!;
  const t = applyEasing(a.easing, (frame - a.frame) / (b.frame - a.frame));
  if (smooth && a.easing !== 'hold') {
    const p0 = (keys[i - 1] ?? a).value, p3 = (keys[i + 2] ?? b).value;
    return 0.5 * (2 * a.value + (b.value - p0) * t + (2 * p0 - 5 * a.value + 4 * b.value - p3) * t * t + (3 * a.value - p0 - 3 * b.value + p3) * t ** 3);
  }
  return a.value + (b.value - a.value) * t;
}

export function baseValue(clip: Clip, prop: AnimatableProperty): number {
  return prop === 'volume' ? clip.audio.volume : clip.transform[prop];
}

export function valueAt(clip: Clip, prop: AnimatableProperty, relFrame: number): number {
  const v = sampleKeyframes(clip.keyframes[prop], relFrame, baseValue(clip, prop), (prop === 'x' || prop === 'y') && clip.transform.smoothPath);
  if (prop === 'opacity') return Math.min(1, Math.max(0, v));
  return prop === 'scale' || prop === 'volume' ? Math.max(0, v) : v;
}

export const ANIMATION_PRESETS = ['Zoom in', 'Zoom out', 'Pan left', 'Pan right', 'Fade in', 'Fade out', 'Spin in', 'Drop in'] as const;
export type AnimationPreset = (typeof ANIMATION_PRESETS)[number];

/** Keyframes for a preset, relative to the clip's current static values. */
export function presetKeyframes(preset: AnimationPreset, clip: Clip, canvas: { width: number; height: number }): Clip['keyframes'] {
  const end = Math.max(1, clip.duration - 1), q = Math.max(1, Math.min(20, Math.floor(clip.duration / 2)));
  const { x, y, scale, rotation, opacity } = clip.transform;
  const seg = (f0: number, v0: number, f1: number, v1: number, easing: Easing = EASINGS['Ease in-out']!): Keyframe[] => [
    { frame: f0, value: v0, easing }, { frame: f1, value: v1, easing: 'linear' }];
  switch (preset) {
    case 'Zoom in': return { scale: seg(0, scale, end, scale * 1.25, 'linear') };
    case 'Zoom out': return { scale: seg(0, scale * 1.25, end, scale, 'linear') };
    case 'Pan left': return { x: seg(0, x + canvas.width * 0.08, end, x - canvas.width * 0.08, 'linear'), scale: seg(0, scale * 1.2, end, scale * 1.2) };
    case 'Pan right': return { x: seg(0, x - canvas.width * 0.08, end, x + canvas.width * 0.08, 'linear'), scale: seg(0, scale * 1.2, end, scale * 1.2) };
    case 'Fade in': return { opacity: seg(0, 0, q, opacity) };
    case 'Fade out': return { opacity: seg(Math.max(0, end - q), opacity, end, 0) };
    case 'Spin in': return { rotation: seg(0, rotation - 180, q, rotation, EASINGS['Ease out']), scale: seg(0, 0, q, scale, EASINGS['Ease out']) };
    case 'Drop in': return { y: seg(0, y - canvas.height, q, y, EASINGS.Overshoot) };
  }
}
