import { VideoSampleSink, type Input, type VideoSample } from 'mediabunny';
import type { ByteSource, MediaAsset } from '@ove/shared-types';
import { openInput, readAll } from './input';

export interface Picture { source: TexImageSource; width: number; height: number; release(): void }

function toPicture(s: VideoSample): Picture {
  if (!s.rotation && !s.flip) {
    const f = s.toVideoFrame();
    return { source: f, width: s.displayWidth, height: s.displayHeight, release: () => f.close() };
  }
  const c = new OffscreenCanvas(s.displayWidth, s.displayHeight);
  s.draw(c.getContext('2d')!, 0, 0);
  return { source: c, width: c.width, height: c.height, release() {} };
}

/** Seconds; tolerates timestamps that round just below a frame boundary. */
const EPS = 0.0005;
const REVERSE_WINDOW = 0.5;

/** One sequential reader. Forward playback decodes each frame once; backward playback decodes in short batches. */
class Cursor {
  private it: AsyncGenerator<VideoSample, void, unknown> | null = null;
  private cur: VideoSample | null = null;
  private next: VideoSample | null = null;
  private back: { t: number; pic: ImageBitmap }[] = [];
  private lock: Promise<unknown> = Promise.resolve();
  lastUsed = 0;
  constructor(private readonly sink: VideoSampleSink, private readonly first: number) {}

  /** Requests on one cursor run in order, so decoder state is never shared between two reads. */
  get(t: number): Promise<Picture | null> {
    const run = this.lock.then(() => this.read(Math.max(t, this.first)));
    this.lock = run.catch(() => {});
    return run;
  }

  private async read(t: number): Promise<Picture | null> {
    this.lastUsed = performance.now();
    const hit = this.fromBack(t);
    if (hit) return hit;
    const c = this.cur;
    if (c && t < c.timestamp - EPS && t > c.timestamp - 0.25) {
      await this.fillBack(t);
      const p = this.fromBack(t);
      if (p) return p;
    }
    if (!c || t < c.timestamp - EPS || t > c.timestamp + 2) await this.seek(t);
    while (this.next && this.next.timestamp <= t + EPS) {
      this.cur?.close();
      this.cur = this.next;
      this.next = (await this.it!.next()).value ?? null;
    }
    return this.cur && toPicture(this.cur);
  }

  private fromBack(t: number): Picture | null {
    if (!this.back.length || t < this.back[0]!.t - EPS) return null;
    if (t > this.back.at(-1)!.t + 0.05) return null;
    const e = this.back.findLast((x) => x.t <= t + EPS);
    return e ? { source: e.pic, width: e.pic.width, height: e.pic.height, release() {} } : null;
  }

  private async fillBack(t: number) {
    const from = Math.max(this.first, t - REVERSE_WINDOW);
    const frames: typeof this.back = [];
    for await (const s of this.sink.samples(from, t + 2 * EPS)) {
      const p = toPicture(s);
      frames.push({ t: s.timestamp, pic: await createImageBitmap(p.source as ImageBitmapSource) });
      p.release();
      s.close();
    }
    this.clearBack();
    this.back = frames;
    // Leave the forward decoder parked at the window start so the next batch counts as "just behind".
    await this.seek(from);
  }
  private clearBack() { for (const b of this.back) b.pic.close(); this.back = []; }

  private async seek(t: number) {
    await this.stop();
    this.it = this.sink.samples(t);
    this.cur = (await this.it.next()).value ?? null;
    this.next = this.cur ? ((await this.it.next()).value ?? null) : null;
    // Past the last frame: hold the last picture.
    this.cur ??= await this.sink.getSample(t);
  }
  private async stop() {
    this.cur?.close();
    this.next?.close();
    this.cur = this.next = null;
    await this.it?.return();
    this.it = null;
  }
  dispose() { return this.lock.then(() => { this.clearBack(); return this.stop(); }).catch(() => {}); }
}

interface OpenMedia { input: Input; sink: VideoSampleSink; first: number }

const SMALL = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** Longest side of a decoded image. A 50-megapixel phone photo would otherwise take 200 MB and exceed what many graphics chips accept. */
const MAX_IMAGE = SMALL ? 4096 : 8192;

/** Decodes pictures on demand for one consumer such as the preview or an export. */
export class PictureStore {
  private media = new Map<string, Promise<OpenMedia | null>>();
  private images = new Map<string, Promise<Picture | null>>();
  private cursors = new Map<string, Cursor>();
  /** Readers that were replaced but may still be reading, with their files. */
  private leaving = new Map<Promise<void>, string>();

  constructor(
    private readonly find: (id: string) => MediaAsset | undefined,
    private readonly open: (locator: string) => Promise<ByteSource>,
    private readonly useProxies: () => boolean,
    /** Each reader holds a video decoder, and phones have few of those. */
    private readonly maxCursors = SMALL ? 5 : 8,
  ) {}

  async frame(mediaId: string, timeUs: number, consumer: string): Promise<Picture | null> {
    const asset = this.find(mediaId);
    if (!asset) return null;
    if (asset.kind === 'image') return this.image(asset);
    if (!asset.hasVideo) return null;
    const locator = this.useProxies() && asset.proxyLocator ? asset.proxyLocator : asset.locator;
    if (!this.media.has(locator)) this.media.set(locator, this.openMedia(locator));
    const opening = this.media.get(locator)!, m = await opening;
    // The project may have been closed, or the file replaced, while it was opening.
    if (!m || this.media.get(locator) !== opening) return null;
    const key = `${consumer}|${locator}`;
    let cur = this.cursors.get(key);
    if (!cur) {
      this.evict();
      this.cursors.set(key, (cur = new Cursor(m.sink, m.first)));
    }
    return cur.get(timeUs / 1e6);
  }

  private evict() {
    while (this.cursors.size >= this.maxCursors) {
      const [k, c] = [...this.cursors].reduce((a, b) => (a[1].lastUsed <= b[1].lastUsed ? a : b));
      this.retire(k, c);
    }
  }

  private retire(key: string, c: Cursor) {
    this.cursors.delete(key);
    const done: Promise<void> = c.dispose().finally(() => this.leaving.delete(done));
    this.leaving.set(done, key);
  }

  private async openMedia(locator: string): Promise<OpenMedia | null> {
    try {
      const input = openInput(await this.open(locator)), track = await input.getPrimaryVideoTrack();
      if (!track) return null;
      return { input, sink: new VideoSampleSink(track), first: await track.getFirstTimestamp() };
    } catch (e) {
      console.warn('Media unavailable', e);
      return null;
    }
  }

  private image(a: MediaAsset): Promise<Picture | null> {
    let p = this.images.get(a.locator);
    if (!p) {
      p = (async () => {
        try {
          const k = MAX_IMAGE / Math.max(a.width, a.height, 1), size = k < 1 ? { resizeWidth: Math.round(a.width * k), resizeHeight: Math.round(a.height * k), resizeQuality: 'high' as const } : {};
          const bmp = await createImageBitmap(new Blob([await readAll(await this.open(a.locator))]), { premultiplyAlpha: 'premultiply', ...size });
          return { source: bmp, width: bmp.width, height: bmp.height, release() {} };
        } catch (e) {
          console.warn('Image unavailable', e);
          return null;
        }
      })();
      this.images.set(a.locator, p);
    }
    return p;
  }

  /** Forgets a locator after relinking or proxy changes. */
  async invalidate(locator?: string) {
    // Forget the files first so no new reader can start, let the running ones finish, and only then close the files.
    const files = [...this.media].filter(([k]) => !locator || k === locator), mine = (k: string) => !locator || k.endsWith(`|${locator}`);
    for (const [k] of files) this.media.delete(k);
    for (const [k, c] of [...this.cursors]) if (mine(k)) this.retire(k, c);
    await Promise.all([...this.leaving].filter(([, k]) => mine(k)).map(([p]) => p));
    for (const [, m] of files) (await m)?.input.dispose();
    for (const [k, i] of this.images) if (!locator || k === locator) { this.images.delete(k); ((await i)?.source as ImageBitmap | undefined)?.close(); }
  }
  dispose() { return this.invalidate(); }
}

/** Evenly spaced JPEG thumbnails as data URLs. */
export async function thumbnails(src: ByteSource, asset: MediaAsset, count: number, height = 160): Promise<string[]> {
  const store = new PictureStore(() => asset, async () => src, () => false);
  const out: string[] = [];
  try {
    const n = asset.kind === 'image' ? 1 : count;
    for (let i = 0; i < n; i++) {
      const p = await store.frame(asset.id, (asset.durationUs * (i + 0.5)) / n, 'thumb');
      if (!p) break;
      const c = new OffscreenCanvas(Math.max(1, Math.round((height * p.width) / p.height)), height);
      c.getContext('2d')!.drawImage(p.source as CanvasImageSource, 0, 0, c.width, c.height);
      p.release();
      out.push(await blobToDataUrl(await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 })));
    }
  } finally {
    await store.dispose();
  }
  return out;
}

export const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result as string);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(b);
});
