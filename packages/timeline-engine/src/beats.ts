import { produce } from 'immer';
import { clipEnd, clipSourceSpanUs, framesToUs, type Project } from '@ove/shared-types';
import { findClip, handles } from './query';

/**
 * Lays clips from one track end to end so each cut lands on a beat. A clip without enough footage ends early
 * and the next one catches the following beat. Returns null when other clips are in the way.
 */
export function cutToBeats(p: Project, ids: string[], beats: readonly number[], every = 1): Project | null {
  const found = ids.flatMap((id) => findClip(p, id) ?? []).sort((a, b) => a.clip.start - b.clip.start), track = found[0]?.track;
  if (!track || track.locked || found.some((f) => f.track.id !== track.id)) return null;
  const grid = [...beats].sort((a, b) => a - b).filter((_, i) => i % every === 0);
  if (grid.length < 2) return null;
  const set = new Set(found.map((f) => f.clip.id)), plan = new Map<string, [number, number]>();
  let at = grid[0]!;
  for (const { clip } of found) {
    const next = grid.find((g) => g >= at + 3), room = clip.duration + handles(p, clip).tail, duration = Math.min(next === undefined ? clip.duration : next - at, room);
    plan.set(clip.id, [at, duration]);
    at += duration;
  }
  if (track.clips.some((c) => !set.has(c.id) && c.start < at && clipEnd(c) > grid[0]!)) return null;
  return produce(p, (d) => {
    const t = d.tracks.find((x) => x.id === track.id)!;
    for (const c of t.clips) {
      const to = plan.get(c.id);
      if (!to) continue;
      // A reversed clip plays from the end of its footage, so changing its length moves the other edge.
      if (c.reversed) c.sourceInUs = Math.max(0, c.sourceInUs + clipSourceSpanUs(c, p.settings.fps) - Math.round(framesToUs(to[1], p.settings.fps) * c.speed));
      [c.start, c.duration] = to;
    }
    t.clips.sort((a, b) => a.start - b.start);
  });
}
