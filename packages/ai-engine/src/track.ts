export interface Box { x: number; y: number; w: number; h: number }
/** Coordinates are fractions of the picture. */
export interface Detection { label: string; score: number; box: Box }
export interface TrackPoint { timeUs: number; box: Box }

export function iou(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}
const near = (a: Box, b: Box) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);

const area = (b: Box) => b.w * b.h;
const MAX_COAST = 5;

/**
 * Links detections of one label over time. Detectors sometimes merge neighbours into
 * one big box or cut an object in half, so a sudden size change counts as a miss and
 * the track coasts on its recent motion. A change that lasts is accepted as real.
 */
export class ObjectTracker {
  readonly points: TrackPoint[] = [];
  private misses = 0;
  constructor(private readonly label: string, private readonly seed: Box) {}

  add(timeUs: number, found: readonly Detection[]) {
    const recent = this.points.slice(-5), last = recent.at(-1), first = recent[0];
    let guess = last?.box ?? this.seed;
    if (last && first && last.timeUs !== first.timeUs) {
      const k = (timeUs - last.timeUs) / (last.timeUs - first.timeUs);
      guess = { ...guess, x: guess.x + (last.box.x - first.box.x) * k, y: guess.y + (last.box.y - first.box.y) * k };
    }
    const sizes = (recent.length ? recent.map((p) => area(p.box)) : [area(this.seed)]).sort((a, b) => a - b), typical = sizes[sizes.length >> 1]!;
    const steady = (d: Detection) => { const r = area(d.box) / typical; return r > 0.6 && r < 1.65; };
    const score = (d: Detection) => iou(d.box, guess) + 0.5 * Math.max(0, 1 - near(d.box, guess) / 0.3) + d.score * 0.1;
    const best = found
      .filter((d) => d.label === this.label && (iou(d.box, guess) > 0.05 || near(d.box, guess) < 0.15) && (steady(d) || this.misses >= MAX_COAST))
      .sort((a, b) => score(b) - score(a))[0];
    if (best) { this.misses = 0; this.points.push({ timeUs, box: best.box }); }
    else if (last && ++this.misses <= MAX_COAST) this.points.push({ timeUs, box: guess });
  }
}

/** The subject to keep in frame: large, confident, and a person when there is one. */
export const mainSubject = (d: readonly Detection[]): Detection | null =>
  d.filter((x) => x.score > 0.5).sort((a, b) => weight(b) - weight(a))[0] ?? null;
const weight = (d: Detection) => Math.sqrt(d.box.w * d.box.h) * d.score * (d.label === 'person' ? 2 : 1);

/** Gaussian smoothing over time, so the virtual camera glides. */
export function smooth(points: readonly { t: number; v: number }[], sigma: number): { t: number; v: number }[] {
  return points.map((p) => { let s = 0, n = 0; for (const q of points) { const w = Math.exp(-((q.t - p.t) ** 2) / (2 * sigma * sigma)); s += q.v * w; n += w; } return { t: p.t, v: s / n }; });
}
/** Drops points that a straight line already describes to within `tolerance` (Ramer-Douglas-Peucker). */
export function simplify(p: { t: number; v: number }[], tolerance: number): { t: number; v: number }[] {
  if (p.length < 3) return p;
  const a = p[0]!, b = p.at(-1)!;
  let worst = 0, at = 0;
  p.forEach((q, i) => { const d = Math.abs(q.v - (a.v + ((b.v - a.v) * (q.t - a.t)) / (b.t - a.t || 1))); if (d > worst) { worst = d; at = i; } });
  return worst <= tolerance ? [a, b] : [...simplify(p.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(p.slice(at), tolerance)];
}
