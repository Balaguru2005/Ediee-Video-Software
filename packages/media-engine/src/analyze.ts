import type { MediaAsset } from '@ove/shared-types';
import { PictureStore } from './pictures';

export interface GrayFrame { timeUs: number; data: Float32Array; width: number; height: number }

/** Visits small grayscale versions of a time range. */
export async function scanFrames(store: PictureStore, asset: MediaAsset, fromUs: number, toUs: number, fps: number, visit: (f: GrayFrame) => void, onProgress: (f: number) => void, signal: AbortSignal) {
  const W = 128, H = 72, ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true })!, step = 1e6 / fps, key = `scan:${crypto.randomUUID()}`;
  for (let t = fromUs; t < toUs; t += step) {
    signal.throwIfAborted();
    const p = await store.frame(asset.id, t, key);
    if (!p) throw new Error('This media could not be read.');
    ctx.drawImage(p.source as CanvasImageSource, 0, 0, W, H);
    p.release();
    const px = ctx.getImageData(0, 0, W, H).data, data = new Float32Array(W * H);
    for (let i = 0; i < data.length; i++) data[i] = px[i * 4]! * 0.299 + px[i * 4 + 1]! * 0.587 + px[i * 4 + 2]! * 0.114;
    visit({ timeUs: Math.round(t), data, width: W, height: H });
    onProgress((t - fromUs) / (toUs - fromUs));
  }
}

/** Finds hard cuts: frames whose change stands far above that of their neighbours. */
export class SceneDetector {
  private prev: GrayFrame | null = null;
  private diffs: { t: number; d: number }[] = [];
  add(f: GrayFrame) {
    if (this.prev) {
      const hist = (g: Float32Array) => { const h = new Float32Array(32); for (const v of g) h[Math.min(31, v >> 3)]! += 1 / g.length; return h; };
      const a = hist(this.prev.data), b = hist(f.data);
      let h = 0, px = 0;
      for (let i = 0; i < 32; i++) h += Math.abs(a[i]! - b[i]!) / 2;
      for (let i = 0; i < f.data.length; i++) px += Math.abs(f.data[i]! - this.prev.data[i]!);
      this.diffs.push({ t: f.timeUs, d: h * 0.5 + (px / f.data.length / 255) * 1.5 });
    }
    this.prev = f;
  }
  cuts(sensitivity = 0.5): number[] {
    const min = 0.35 - 0.3 * sensitivity, out: number[] = [];
    this.diffs.forEach(({ t, d }, i) => {
      const near = this.diffs.slice(Math.max(0, i - 6), i + 7).filter((x) => x.t !== t).map((x) => x.d).sort((a, b) => a - b);
      const median = near[Math.floor(near.length / 2)] ?? 0;
      if (d > min && d > median * 4 && t - (out.at(-1) ?? -Infinity) > 300_000) out.push(t);
    });
    return out;
  }
}

/** Global translation from a to b in pixels, by coarse-to-fine block matching with sub-pixel refinement. */
export function estimateShift(a: GrayFrame, b: GrayFrame, range = 12): [number, number] {
  const { width: W, height: H } = a, m = range + 1;
  const cost = (dx: number, dy: number, step: number) => {
    let s = 0, n = 0;
    for (let y = m; y < H - m; y += step) for (let x = m; x < W - m; x += step) { s += Math.abs(a.data[y * W + x]! - b.data[(y + dy) * W + x + dx]!); n++; }
    return s / n;
  };
  let best: [number, number] = [0, 0], c = cost(0, 0, 3);
  for (const [r, st, px] of [[range, 2, 3], [2, 1, 2]] as const) {
    const [ox, oy] = best;
    if (px === 2) c = cost(ox, oy, px);
    for (let dy = -r; dy <= r; dy += st) for (let dx = -r; dx <= r; dx += st) {
      const x = ox + dx, y = oy + dy;
      if (Math.abs(x) > range || Math.abs(y) > range) continue;
      const v = cost(x, y, px);
      if (v < c) { c = v; best = [x, y]; }
    }
  }
  const [x, y] = best, sub = (l: number, h: number) => { const d = l + h - 2 * c; return d > 1e-6 ? Math.max(-0.5, Math.min(0.5, (l - h) / (2 * d))) : 0; };
  if (Math.abs(x) >= range || Math.abs(y) >= range) return best;
  return [x + sub(cost(x - 1, y, 2), cost(x + 1, y, 2)), y + sub(cost(x, y - 1, 2), cost(x, y + 1, 2))];
}

/** Smooths the camera path; samples are the correction to apply at each time, in fractions of the picture. */
export class Stabilizer {
  private prev: GrayFrame | null = null;
  private path: { t: number; x: number; y: number }[] = [];
  add(f: GrayFrame) {
    const last = this.path.at(-1), [dx, dy] = this.prev ? estimateShift(this.prev, f) : [0, 0];
    this.path.push({ t: f.timeUs, x: (last?.x ?? 0) + dx / f.width, y: (last?.y ?? 0) + dy / f.height });
    this.prev = f;
  }
  result(radius: number, maxShift = 0.08): { zoom: number; samples: [number, number, number][] } {
    const clamp = (v: number) => Math.max(-maxShift, Math.min(maxShift, v));
    const samples = this.path.map((p, i): [number, number, number] => {
      let sx = 0, sy = 0, sw = 0;
      for (let j = -radius * 2; j <= radius * 2; j++) { const q = this.path[Math.min(this.path.length - 1, Math.max(0, i + j))]!, w = Math.exp(-(j * j) / (2 * radius * radius)); sx += q.x * w; sy += q.y * w; sw += w; }
      return [p.t, clamp(p.x - sx / sw), clamp(p.y - sy / sw)];
    });
    const need = samples.reduce((m, s) => Math.max(m, Math.abs(s[1]), Math.abs(s[2])), 0);
    return { zoom: 1 / (1 - 2 * need), samples };
  }
}
