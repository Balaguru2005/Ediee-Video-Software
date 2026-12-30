import { clipEnd, clipSourceSpanUs, framesToUs, type Clip, type Project, type Track } from '@ove/shared-types';

export function findClip(p: Project, clipId: string): { track: Track; clip: Clip; index: number } | null {
  for (const track of p.tracks) {
    const index = track.clips.findIndex((c) => c.id === clipId);
    if (index >= 0) return { track, clip: track.clips[index]!, index };
  }
  return null;
}

export const acceptsKind = (track: Track, kind: Clip['kind']): boolean =>
  track.kind === 'audio' ? kind === 'audio' : track.kind === 'text' ? kind === 'text' : kind === 'video' || kind === 'image';

/** Clips plus everything grouped with them. */
export function expandGroups(p: Project, ids: Iterable<string>): string[] {
  const set = new Set(ids);
  const groups = new Set<string>();
  for (const t of p.tracks) for (const c of t.clips) if (c.groupId && set.has(c.id)) groups.add(c.groupId);
  for (const t of p.tracks) for (const c of t.clips) if (c.groupId && groups.has(c.groupId)) set.add(c.id);
  return [...set];
}

/** Images and text have no intrinsic length; Infinity means unlimited. */
export function sourceDurationUs(p: Project, c: Clip): number {
  if (c.kind === 'image' || c.kind === 'text' || !c.mediaId) return Infinity;
  return p.media[c.mediaId]?.durationUs || Infinity;
}

/** How many more timeline frames the source can supply on either side of the clip. */
export function handles(p: Project, c: Clip): { head: number; tail: number } {
  const total = sourceDurationUs(p, c);
  if (total === Infinity) return { head: Infinity, tail: Infinity };
  const per = framesToUs(1, p.settings.fps) * c.speed;
  const before = Math.floor(c.sourceInUs / per + 1e-3);
  const after = Math.max(0, Math.floor((total - c.sourceInUs - clipSourceSpanUs(c, p.settings.fps)) / per + 1e-2));
  return c.reversed ? { head: after, tail: before } : { head: before, tail: after };
}

export const isFree = (t: Track, start: number, duration: number, ignore?: ReadonlySet<string>) =>
  start >= 0 && t.clips.every((c) => ignore?.has(c.id) || clipEnd(c) <= start || c.start >= start + duration);

/** Closest non-negative start where `duration` fits. */
export function nearestFree(t: Track, start: number, duration: number, ignore?: ReadonlySet<string>): number {
  const want = Math.max(0, start);
  if (isFree(t, want, duration, ignore)) return want;
  const others = t.clips.filter((c) => !ignore?.has(c.id));
  let best = others.length ? clipEnd(others.at(-1)!) : 0;
  for (const c of others)
    for (const cand of [clipEnd(c), c.start - duration])
      if (isFree(t, cand, duration, ignore) && Math.abs(cand - want) < Math.abs(best - want)) best = cand;
  return best;
}
