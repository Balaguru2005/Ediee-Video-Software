import { useEffect, useRef, useState } from 'react';
import { getEffect } from '@ove/effects-engine';
import type { MediaAsset } from '@ove/shared-types';
import photo from '../assets/sample.webp';
import cutout from '../assets/sample-cutout.webp';
import dusk from '../assets/sample-dusk.webp';
import { session } from '../state/session';
import { useEditor, useProject } from '../state/store';
import type { SampleRequest } from './sample.worker';

const W = 192, H = 108;
let worker: Worker | null = null, seq = 0;
const waiting = new Map<number, (b: ImageBitmap | null) => void>();
let cache = new Map<string, ImageBitmap>(), sent = '', source: { key: string; url: string | null } = { key: 'photo', url: null };

/** Loads a picture and fills a tile with it. */
async function fill(url: string): Promise<OffscreenCanvas> {
  const i = new Image(), c = new OffscreenCanvas(W, H);
  i.src = url;
  await i.decode();
  const k = Math.max(W / i.width, H / i.height), w = i.width * k, h = i.height * k, g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  // Tall pictures usually keep the face near the top.
  g.drawImage(i, (W - w) / 2, (H - h) * 0.3, w, h);
  return c;
}

async function pictures(): Promise<Pick<SampleRequest, 'from' | 'to' | 'cutout'>> {
  // A transition needs two pictures that differ, so the photo is followed by its mirrored dusk version.
  const [a, b, c] = await Promise.all([source.url ?? photo, source.url ? photo : dusk, cutout].map(async (u) => createImageBitmap(await fill(u))));
  return { from: a, to: b, cutout: c };
}

let chain: Promise<unknown> = Promise.resolve();
/** One at a time, so a long list never floods the graphics card. */
function render(kind: SampleRequest['kind'], type: string, time: number, wanted: () => boolean): Promise<ImageBitmap | null> {
  const job = chain.then(async () => {
    if (!wanted()) return null;
    // The chosen picture can change while this one loads, so remember which one was really sent.
    const key = source.key, pics = sent === key ? {} : await pictures();
    sent = key;
    if (!worker) {
      worker = new Worker(new URL('./sample.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: number; bitmap: ImageBitmap | null }>) => { waiting.get(e.data.id)?.(e.data.bitmap); waiting.delete(e.data.id); };
      worker.onerror = () => { for (const f of waiting.values()) f(null); waiting.clear(); };
    }
    const id = ++seq, w = worker;
    return new Promise<ImageBitmap | null>((ok) => { waiting.set(id, ok); w.postMessage({ id, kind, type, time, ...pics } satisfies SampleRequest, Object.values(pics) as Transferable[]); });
  }).catch(() => null);
  chain = job;
  return job;
}

/** Samples use the selected clip's own picture, then any picture in the project, then the bundled camera photo. */
export function useSampleSource(): string {
  const media = useProject((p) => p.media), sel = useEditor((s) => s.selection[0]);
  const chosen = useProject((p) => { for (const t of p.tracks) for (const c of t.clips) if (c.id === sel) return c.mediaId; return null; });
  const usable = (m?: MediaAsset) => (m?.hasVideo && !m.folder.startsWith('Sticker') && !m.name.startsWith('Sticker ') && !m.name.startsWith('Matte ') ? m : undefined);
  const pic = usable(chosen ? media[chosen] : undefined) ?? Object.values(media).find(usable), [key, setKey] = useState(source.key);
  useEffect(() => {
    let live = true;
    const use = (k: string, url: string | null) => { if (!live) return; if (source.key !== k) { source = { key: k, url }; for (const b of cache.values()) b.close(); cache = new Map(); } setKey(k); };
    if (pic) { if (source.key === pic.locator) setKey(pic.locator); else session().samplePicture(pic).then((t) => (t ? use(pic.locator, t) : use('photo', null)), () => use('photo', null)); } else use('photo', null);
    return () => { live = false; };
  }, [pic?.locator]);
  return key;
}

/** A live picture of what something does. Moves while `playing` if there is movement to show. */
export function Sample({ kind, type, sourceKey, playing }: { kind: 'effect' | 'transition'; type: string | null; sourceKey: string; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver((e) => setSeen(e.at(-1)!.isIntersecting), { rootMargin: '80px' });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  const moves = kind === 'transition' || !!(type && getEffect(type)?.animated);
  useEffect(() => {
    if (!seen) return;
    let live = true;
    const show = (b: ImageBitmap | null) => { if (live && b) ref.current?.getContext('2d')!.drawImage(b, 0, 0); }, name = type ?? 'copy', key = `${kind}:${name}`;
    const still = async () => {
      let b = cache.get(key) ?? null;
      if (!b) { b = await render(kind, name, kind === 'transition' ? 0.4 : 0.6, () => live); if (b && source.key === sourceKey) cache.set(key, b); }
      show(b);
    };
    if (!playing || !moves || matchMedia('(prefers-reduced-motion: reduce)').matches) { void still(); return () => { live = false; }; }
    void (async () => {
      const t0 = performance.now();
      while (live) {
        const s = (performance.now() - t0) / 1000, k = (s % 1.5) / 1.1, b = await render(kind, name, kind === 'transition' ? Math.min(1, k) : s, () => live);
        show(b);
        b?.close();
        if (!b) break;
        await new Promise((r) => requestAnimationFrame(r));
      }
    })();
    return () => { live = false; };
  }, [seen, playing, moves, kind, type, sourceKey]);
  return <canvas ref={ref} width={W} height={H} aria-hidden className="block aspect-video w-full bg-bg" />;
}

/** A choice shown by its result: the picture first, its name under it. */
export function SampleTile({ kind, type, name, sourceKey, pressed, onClick }: { kind: 'effect' | 'transition'; type: string | null; name: string; sourceKey: string; pressed?: boolean; onClick(): void }) {
  const [on, setOn] = useState(false);
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} onPointerEnter={() => setOn(true)} onPointerLeave={() => setOn(false)} onFocus={() => setOn(true)} onBlur={() => setOn(false)} className="group min-w-0 text-left">
      <span className={`block overflow-hidden rounded-lg shadow-[0_2px_8px_rgb(0_0_0_/_0.45)] outline-2 -outline-offset-2 ${pressed ? 'outline-accent' : 'outline-transparent group-hover:outline-text/70'}`}><Sample kind={kind} type={type} sourceKey={sourceKey} playing={on} /></span>
      <span className={`block truncate pt-1 pb-0.5 ${pressed ? 'text-accent' : ''}`}>{name}</span>
    </button>
  );
}
