import { clipSourceSpanUs, framesToUs, type Project } from '@ove/shared-types';
import { editTrackAfter } from './edit-clip';
import { findClip } from './query';

/** Speed as a function of position (0..1) in the source footage. */
export const RAMPS: Record<string, (x: number) => number> = {
  'Slow middle': (x) => 2 - 1.6 * Math.exp(-(((x - 0.5) / 0.18) ** 2)),
  'Fast middle': (x) => 0.7 + 3.3 * Math.exp(-(((x - 0.5) / 0.2) ** 2)),
  'Speed up': (x) => 0.5 * 6 ** x,
  'Slow down': (x) => 3 * 6 ** -x,
  'Two hits': (x) => 2.6 - 2.1 * Math.max(Math.exp(-(((x - 0.3) / 0.09) ** 2)), Math.exp(-(((x - 0.72) / 0.09) ** 2))),
};
const N = 64;

/** Plays the same footage along a smooth speed curve. `clip.speed` becomes the average; `clip.warp` holds the shape. */
export function rampSpeed(p: Project, clipId: string, curve: (x: number) => number): Project {
  const f = findClip(p, clipId);
  if (!f || f.track.locked || f.clip.kind !== 'video') return p;
  // Time spent reaching each point of the footage, then inverted to footage position at each moment.
  const spent = [0];
  for (let i = 0; i < N; i++) spent.push(spent[i]! + 1 / Math.min(8, Math.max(0.1, curve((i + 0.5) / N))) / N);
  const total = spent[N]!, span = clipSourceSpanUs(f.clip, p.settings.fps), duration = Math.round((span * total) / framesToUs(1, p.settings.fps));
  if (duration < 4) return p;
  const warp = Array.from({ length: N + 1 }, (_, j) => {
    const t = (j / N) * total, i = Math.min(N - 1, Math.max(0, spent.findIndex((s) => s > t) - 1));
    return j === N ? 1 : (i + (t - spent[i]!) / (spent[i + 1]! - spent[i]!)) / N;
  });
  return editTrackAfter(p, clipId, (c) => {
    const k = duration / c.duration;
    for (const keys of Object.values(c.keyframes)) for (const key of keys ?? []) key.frame = Math.round(key.frame * k);
    c.duration = duration;
    c.speed = span / framesToUs(duration, p.settings.fps);
    c.warp = warp;
  });
}
