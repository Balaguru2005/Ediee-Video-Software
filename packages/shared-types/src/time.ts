import type { Clip, Rational, Track } from './schema';

export const US = 1_000_000;

export const fpsValue = (r: Rational) => r.num / r.den;
export const framesToSeconds = (f: number, r: Rational) => (f * r.den) / r.num;
export const framesToUs = (f: number, r: Rational) => Math.round((f * r.den * US) / r.num);
/** Nearest frame. */
export const usToFrames = (us: number, r: Rational) => Math.round((us * r.num) / (r.den * US));
export const secondsToFrames = (s: number, r: Rational) => Math.round((s * r.num) / r.den);

export const clipEnd = (c: Clip) => c.start + c.duration;

export const projectDuration = (tracks: readonly Track[]) =>
  tracks.reduce((m, t) => Math.max(m, t.clips.length ? clipEnd(t.clips[t.clips.length - 1]!) : 0), 0);

/** Length of source media a clip consumes. */
export const clipSourceSpanUs = (c: Clip, r: Rational) => Math.round(framesToUs(c.duration, r) * c.speed);

/** Share of the footage played at `x` (0..1) of the clip; straight outside that range. */
export function warpAt(warp: readonly number[] | null, x: number): number {
  if (!warp || x <= 0 || x >= 1) return x;
  const n = warp.length - 1, i = Math.min(n - 1, Math.floor(x * n));
  return warp[i]! + (warp[i + 1]! - warp[i]!) * (x * n - i);
}

/** Maps a (possibly out-of-range) clip-relative frame to a source timestamp. */
export function sourceTimeUs(c: Clip, relFrame: number, r: Rational): number {
  const span = clipSourceSpanUs(c, r), offset = c.warp ? span * warpAt(c.warp, relFrame / c.duration) : framesToUs(relFrame, r) * c.speed;
  if (!c.reversed) return Math.round(c.sourceInUs + offset);
  // Frame 0 of a reversed clip shows the last source frame in the span.
  const us = Math.round(c.sourceInUs + span - framesToUs(1, r) * c.speed - offset);
  return c.warp ? Math.max(c.sourceInUs, us) : us;
}

/** The clip-relative frame (with fraction) at which a forward clip shows a source timestamp. */
export function frameAtSource(c: Clip, us: number, r: Rational): number {
  const x = (us - c.sourceInUs) / clipSourceSpanUs(c, r);
  if (!c.warp || x <= 0 || x >= 1) return x * c.duration;
  const i = Math.max(1, c.warp.findIndex((w) => w >= x)), a = c.warp[i - 1]!, b = c.warp[i]!;
  return ((i - 1 + (b > a ? (x - a) / (b - a) : 0)) / (c.warp.length - 1)) * c.duration;
}

export function formatTimecode(f: number, r: Rational): string {
  const base = Math.max(1, Math.round(fpsValue(r)));
  const n = Math.max(0, Math.floor(f));
  const s = Math.floor(n / base);
  const p = (v: number) => String(v).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(n % base)}`;
}
