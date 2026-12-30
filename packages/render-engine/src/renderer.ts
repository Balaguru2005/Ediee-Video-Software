import { framesToSeconds, type Project } from '@ove/shared-types';
import type { Lut3D } from '@ove/effects-engine';
import { buildFrameGraph, type LayerNode } from './frame-graph';
import { Compositor, type Source } from './compositor';
import { drawText } from './text';

export interface PictureFrame { source: Source; width: number; height: number; release(): void }

/** Supplies decoded pictures. `consumer` identifies a sequential reader, normally the clip id. */
export interface PictureProvider {
  frame(mediaId: string, timeUs: number, consumer: string): Promise<PictureFrame | null>;
  lut(mediaId: string): Promise<Lut3D | null>;
}

/** Draws project frames. The same class produces the preview and the export. */
export class ProjectRenderer {
  readonly compositor: Compositor;
  private textCache = new Map<string, OffscreenCanvas>();

  constructor(canvas: OffscreenCanvas | HTMLCanvasElement, private readonly provider: PictureProvider) {
    this.compositor = new Compositor(canvas);
  }

  /** Returns false if `isStale` turned true while media was loading; nothing is drawn then. */
  async render(p: Project, frame: number, width: number, height: number, isStale: () => boolean = () => false): Promise<boolean> {
    const graph = buildFrameGraph(p, frame);
    const held: PictureFrame[] = [];
    const hold = async (id: string | null | undefined, us: number, consumer: string) => {
      const f = id ? await this.provider.frame(id, us, consumer) : null;
      if (f) held.push(f);
      return f;
    };
    const load = async (n: LayerNode | null) => {
      if (!n) return null;
      for (const e of n.clip.effects)
        if (e.lutMediaId && e.enabled && !this.compositor.hasLut(e.lutMediaId)) {
          const lut = await this.provider.lut(e.lutMediaId);
          if (lut) this.compositor.setLut(e.lutMediaId, lut);
        }
      if (n.clip.adjustment) return null;
      if (n.clip.kind === 'text') return { n, pic: this.text(n, width, height, width / p.settings.width), matte: null };
      const [pic, matte] = await Promise.all([
        hold(n.clip.mediaId, n.sourceUs, n.clip.id),
        n.clip.matteEnabled ? hold(n.clip.matteMediaId, n.sourceUs, `${n.clip.id}:matte`) : null,
      ]);
      return pic && { n, pic, matte: matte?.source ?? null };
    };
    try {
      const results = await Promise.allSettled(graph.map(async (g) =>
        g.kind === 'clip'
          ? { a: await load(g.layer), b: null, mask: null }
          : (([a, b, m]) => ({ a, b, mask: m?.source ?? null }))(await Promise.all([load(g.from), load(g.to), hold(g.transition.maskMediaId, 0, 'mask')]))));
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
      const loaded = results.map((r) => (r as PromiseFulfilledResult<{ a: Awaited<ReturnType<typeof load>>; b: Awaited<ReturnType<typeof load>>; mask: Source | null }>).value);
      if (isStale()) return false;
      const c = this.compositor, time = framesToSeconds(frame, p.settings.fps);
      if (c.gl.isContextLost()) throw new Error('The graphics device was reset. Reload to continue; your project is saved.');
      c.resize(width, height);
      const draw = (l: Awaited<ReturnType<typeof load>>) => (l ? c.layer(l.n, l.pic.source, l.pic.width, l.matte, p.settings.width, time) : null);
      let acc = c.begin(p.settings.background);
      graph.forEach((g, i) => {
        const l = loaded[i]!;
        if (g.kind === 'clip') {
          if (g.layer.clip.adjustment) { acc = c.adjust(acc, g.layer.clip.effects, time, g.layer.opacity); return; }
          const t = draw(l.a);
          if (t) acc = c.blend(acc, t, g.layer.opacity, g.layer.clip.transform.blend);
          return;
        }
        // Opacity is applied before mixing because both sides may differ.
        const side = (x: typeof l.a) => { const t = draw(x); return t ? (x!.n.opacity < 1 ? c.blend(c.blank(), t, x!.n.opacity, 'normal') : t) : c.blank(); };
        const lead = g.to ?? g.from!;
        acc = c.blend(acc, c.transition(side(l.a), side(l.b), g.transition, g.progress, l.mask), 1, lead.clip.transform.blend);
      });
      c.present(acc);
      return true;
    } finally {
      for (const f of held) f.release();
    }
  }

  private text(n: LayerNode, w: number, h: number, k: number): PictureFrame {
    const key = JSON.stringify([n.clip.text, w, h, Number.isFinite(n.visibleChars) ? n.visibleChars : -1, n.activeWord, n.letters]);
    let canvas = this.textCache.get(key);
    if (!canvas) {
      canvas = new OffscreenCanvas(w, h);
      drawText(canvas.getContext('2d')!, n.clip.text!, w, h, k, n.visibleChars, n.activeWord, n.letters);
      this.textCache.set(key, canvas);
      if (this.textCache.size > 24) this.textCache.delete(this.textCache.keys().next().value!);
    }
    return { source: canvas, width: w, height: h, release() {} };
  }
  /** Call after a custom font finishes loading. */
  invalidateText() { this.textCache.clear(); }
  dispose() { this.compositor.dispose(); this.textCache.clear(); }
}
