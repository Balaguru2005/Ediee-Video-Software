import { createEffect, getEffect } from '@ove/effects-engine';
import { Compositor, type LayerNode } from '@ove/render-engine';
import { createClip, defaultTransition } from '@ove/shared-types';

/** Draws one small picture of an effect, filter or transition at a time, away from the page's thread. */
export interface SampleRequest { id: number; kind: 'effect' | 'transition'; type: string; time: number; from?: ImageBitmap; to?: ImageBitmap; cutout?: ImageBitmap }
export const SAMPLE_W = 192, SAMPLE_H = 108;

let comp: Compositor | null = null, pics: Partial<Record<'from' | 'to' | 'cutout', ImageBitmap>> = {};
const layer = (c: Compositor, pic: ImageBitmap, effect?: string, time = 0) => {
  const clip = createClip({ kind: 'image', start: 0, duration: 30 }), def = effect ? getEffect(effect) : undefined;
  if (def) {
    const e = createEffect(def.type);
    // Sizes are set for a full frame, so at this scale outlines need their widest setting to be seen.
    if (def.category === 'Body') for (const p of def.params) if (['width', 'size', 'distance', 'x', 'y'].includes(p.key)) e.params[p.key] = p.max;
    // These two are too gentle to see this small at their usual strength.
    const strength = def.params.find((p) => p.key === 'radius' || p.key === 'length');
    if (def.category === 'Blur' && strength) e.params[strength.key] = Math.min(strength.max, strength.default * 4);
    clip.effects.push(e);
  }
  const n: LayerNode = { clip, relFrame: 0, sourceUs: 0, opacity: 1, x: 0, y: 0, width: SAMPLE_W, height: SAMPLE_H, rotation: 0, velocity: [0.06, 0], stabilize: null, visibleChars: Infinity } as LayerNode;
  return c.layer(n, pic, pic.width, null, SAMPLE_W, time);
};

self.onmessage = (e: MessageEvent<SampleRequest>) => {
  const { id, kind, type, time, from, to, cutout } = e.data;
  if (from) { for (const p of Object.values(pics)) p?.close(); pics = { from, to, cutout }; }
  try {
    if (!comp) { comp = new Compositor(new OffscreenCanvas(SAMPLE_W, SAMPLE_H)); comp.resize(SAMPLE_W, SAMPLE_H); }
    const c = comp, body = kind === 'effect' && getEffect(type)?.category === 'Body';
    let out = c.begin(body ? '#8a939c' : '#000000');
    const top = kind === 'transition' ? c.transition(layer(c, pics.from!), layer(c, pics.to!), defaultTransition(type), time, null) : layer(c, body ? pics.cutout! : pics.from!, type, time);
    out = c.blend(out, top, 1, 'normal');
    c.present(out);
    const bitmap = (c.canvas as OffscreenCanvas).transferToImageBitmap();
    self.postMessage({ id, bitmap }, { transfer: [bitmap] });
  } catch { self.postMessage({ id, bitmap: null }); }
};
