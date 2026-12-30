import { clipEnd, type Project } from '@ove/shared-types';

export function snapPoints(p: Project, playhead: number, exclude: ReadonlySet<string>): number[] {
  const pts = new Set<number>([0, playhead, ...p.markers.map((m) => m.frame)]);
  for (const t of p.tracks) for (const c of t.clips) if (!exclude.has(c.id)) pts.add(c.start).add(clipEnd(c));
  return [...pts];
}

/** Adjusts `delta` so one of `edges` lands on the nearest point within `threshold` frames. */
export function snapDelta(edges: number[], delta: number, points: number[], threshold: number): { delta: number; at: number | null } {
  let best: { delta: number; at: number | null } = { delta, at: null };
  let dist = threshold + 1e-9;
  for (const e of edges) for (const pt of points) {
    const d = Math.abs(pt - (e + delta));
    if (d < dist) { dist = d; best = { delta: pt - e, at: pt }; }
  }
  return best;
}
