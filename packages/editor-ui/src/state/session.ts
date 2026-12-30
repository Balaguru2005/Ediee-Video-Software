import { AudioMixer, AudioPlayer } from '@ove/audio-engine';
import { parseCube } from '@ove/effects-engine';
import { blobToDataUrl, computePeaks, PictureStore, readAll, thumbnails } from '@ove/media-engine';
import { Autosave, parseProject } from '@ove/project-engine';
import { ProjectRenderer, type PictureProvider } from '@ove/render-engine';
import { fpsValue, projectDuration, type MediaAsset, type PlatformAdapter, type Project } from '@ove/shared-types';
import { errorText, getEditor, loadProject, project, setEditor, toast, useEditor } from './store';

let adapterRef: PlatformAdapter | null = null;
export const setAdapter = (a: PlatformAdapter) => { adapterRef = a; };
export const adapter = (): PlatformAdapter => { if (!adapterRef) throw new Error('Platform adapter is not set.'); return adapterRef; };

/** Pictures and LUTs for a project snapshot. Exports get their own so they never disturb the preview. */
export function createProvider(getProject: () => Project, useProxies: () => boolean): PictureProvider & { store: PictureStore } {
  const store = new PictureStore((id) => getProject().media[id], (l) => adapter().media.open(l), useProxies);
  return {
    store,
    frame: (id, us, consumer) => store.frame(id, us, consumer),
    async lut(id) {
      const m = getProject().media[id];
      try { return m ? parseCube(new TextDecoder().decode(await readAll(await adapter().media.open(m.locator), 64 * 2 ** 20))) : null; } catch (e) { toast(errorText(e), 'error'); return null; }
    },
  };
}

/** Loads custom fonts so canvas text can use them. */
export async function loadFonts(p: Project) {
  for (const m of Object.values(p.media)) {
    if (m.kind !== 'font' || [...document.fonts].some((f) => f.family.replace(/["']/g, '') === `ove-${m.id}`)) continue;
    try { document.fonts.add(await new FontFace(`ove-${m.id}`, await readAll(await adapter().media.open(m.locator))).load()); }
    catch { toast(`The font "${m.name}" could not be loaded.`, 'error'); }
  }
}

/** Owns everything alive while a project is open: preview, playback, autosave and caches. */
export class Session {
  readonly canvas = document.createElement('canvas');
  readonly provider = createProvider(project, () => getEditor().useProxies);
  readonly mixer = new AudioMixer((l) => adapter().media.open(l));
  readonly player = new AudioPlayer(this.mixer, project);
  readonly renderer = new ProjectRenderer(this.canvas, this.provider);
  private readonly autosave = new Autosave<Project>((p) => adapter().projects.save(p, this.snapshot()), (save, e) => { setEditor({ save }); if (e) toast(`Your project could not be saved: ${errorText(e)}`, 'error'); });
  private thumbs = new Map<string, Promise<string[]>>();
  private peaks = new Map<string, Promise<Float32Array>>();
  private raf = 0;
  private busy = false;
  private dirty = true;
  private drawn: { p: Project; frame: number; scale: number } | null = null;
  private lastError = '';
  /** Falls below 1 when a slow device cannot keep up during playback, and returns to 1 on pause. */
  private ease = 1;
  private pace = { shown: 0, passed: 0, last: -1 };
  private closed = false;
  private readonly unsubscribe: () => void;
  private readonly flush = () => void this.autosave.flush();

  constructor() {
    this.canvas.dataset.testid = 'preview-canvas';
    this.unsubscribe = useEditor.subscribe((s, prev) => {
      if (s.history && prev.history && s.history.present !== prev.history.present) this.autosave.schedule(s.history.present);
      if (s.useProxies !== prev.useProxies) this.dirty = true;
    });
    this.player.onError = (e) => { this.pause(); toast(`Playback stopped: ${errorText(e)}`, 'error'); };
    addEventListener('pagehide', this.flush);
    document.addEventListener('visibilitychange', this.flush);
    void loadFonts(project()).then(() => this.redraw());
    void this.checkMissing();
    this.loop();
  }

  private loop = () => {
    if (this.closed) return;
    this.raf = requestAnimationFrame(this.loop);
    const s = getEditor(), p = s.history!.present;
    let frame = s.playhead;
    if (s.playing) {
      const end = projectDuration(p.tracks);
      frame = Math.floor(this.player.time * fpsValue(p.settings.fps) + 1e-3);
      if (frame >= end) { this.pause(); frame = Math.max(0, end - 1); }
      if (frame !== s.playhead) setEditor({ playhead: frame });
    }
    if (!s.playing) { this.ease = 1; this.pace = { shown: 0, passed: 0, last: -1 }; }
    const d = this.drawn, scale = Math.min(s.previewScale, Math.max(0.2, s.previewScale * this.ease));
    if (this.busy) return;
    const current = !this.dirty && !!d && d.p === p && d.frame === frame && d.scale === scale;
    this.settled(current);
    if (current) return;
    if (s.playing) this.keepPace(frame, fpsValue(p.settings.fps));
    this.busy = true;
    this.dirty = false;
    const px = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
    this.renderer.render(p, frame, px(p.settings.width), px(p.settings.height), () => this.closed)
      .then(() => { this.lastError = ''; }, (e) => { const t = errorText(e); if (t !== this.lastError && !this.closed) toast(`Preview: ${t}`, 'error'); this.lastError = t; console.error(e); })
      .finally(() => { this.busy = false; this.drawn = { p, frame, scale }; this.canvas.dataset.frame = String(frame); });
  };

  /** Marks on the canvas whether it shows the latest edit, so tests can wait for it instead of guessing. */
  private settled(yes: boolean) { const v = String(yes); if (this.canvas.dataset.settled !== v) this.canvas.dataset.settled = v; }

  /** Sound sets the pace, so a slow device skips pictures. If over a third are skipped for a second, draw smaller ones. */
  private keepPace(frame: number, fps: number) {
    const q = this.pace;
    if (q.last >= 0 && frame > q.last) { q.shown++; q.passed += frame - q.last; }
    q.last = frame;
    if (q.passed < fps) return;
    if (q.shown / q.passed < 0.66 && this.ease > 0.4) this.ease *= 0.7;
    q.shown = q.passed = 0;
  }

  redraw() { this.renderer.invalidateText(); this.dirty = true; }

  async play() {
    const p = project(), end = projectDuration(p.tracks);
    if (!end) return;
    const from = getEditor().playhead >= end - 1 ? 0 : getEditor().playhead;
    setEditor({ playhead: from });
    try { await this.player.play(from / fpsValue(p.settings.fps) + 1e-4, getEditor().volume); setEditor({ playing: true }); } catch (e) { toast(`Playback could not start: ${errorText(e)}`, 'error'); }
  }
  pause() { this.player.stop(); setEditor({ playing: false }); }
  toggle() { if (getEditor().playing) this.pause(); else void this.play(); }
  seek(frame: number) {
    if (getEditor().playing) this.pause();
    setEditor({ playhead: Math.max(0, Math.round(frame)) });
  }

  thumbnails(m: MediaAsset): Promise<string[]> {
    let t = this.thumbs.get(m.locator);
    if (!t) {
      t = (async () => thumbnails(await adapter().media.open(m.locator), m, Math.min(24, Math.max(1, Math.ceil(m.durationUs / 2e6)))))();
      this.thumbs.set(m.locator, t);
      t.catch(() => this.thumbs.delete(m.locator));
    }
    return t;
  }
  /** One larger picture from the middle, clear enough to judge an effect by. */
  async samplePicture(m: MediaAsset): Promise<string | null> { return (await thumbnails(await adapter().media.open(m.locator), m, 1, 240))[0] ?? null; }
  waveform(m: MediaAsset): Promise<Float32Array> {
    let t = this.peaks.get(m.locator);
    if (!t) {
      t = (async () => computePeaks(await adapter().media.open(m.locator)))();
      this.peaks.set(m.locator, t);
      t.catch(() => this.peaks.delete(m.locator));
    }
    return t;
  }

  async checkMissing() {
    const ms = Object.values(project().media), ok = await Promise.all(ms.map((m) => adapter().media.exists(m.locator).catch(() => false)));
    if (!this.closed) setEditor({ missing: ms.filter((_, i) => !ok[i]).map((m) => m.id) });
  }
  async mediaChanged(locator: string) { await this.provider.store.invalidate(locator); await this.mixer.invalidate(); this.dirty = true; void this.checkMissing(); }

  private snapshot(): string | null {
    if (!this.canvas.width || !this.drawn) return null;
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = Math.round((320 * this.canvas.height) / this.canvas.width);
    c.getContext('2d')!.drawImage(this.canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  }
  /** PNG of the source picture at a time, for freeze frames. */
  async still(m: MediaAsset, us: number): Promise<Blob> {
    const p = await this.provider.store.frame(m.id, us, 'still');
    if (!p) throw new Error('This frame could not be read.');
    const c = new OffscreenCanvas(p.width, p.height);
    c.getContext('2d')!.drawImage(p.source as CanvasImageSource, 0, 0, p.width, p.height);
    p.release();
    return c.convertToBlob({ type: 'image/png' });
  }

  async close() {
    this.pause();
    await this.autosave.flush();
    this.closed = true;
    cancelAnimationFrame(this.raf);
    this.unsubscribe();
    this.autosave.dispose();
    removeEventListener('pagehide', this.flush);
    document.removeEventListener('visibilitychange', this.flush);
    await this.provider.store.dispose();
    await this.mixer.invalidate();
    this.renderer.dispose();
  }
}

let current: Session | null = null;
export const session = (): Session => { if (!current) throw new Error('No project is open.'); return current; };
let switching: Promise<unknown> = Promise.resolve();
/** Opening and closing are queued so a quick back-and-forth cannot leave two sessions alive. */
export function openProject(id: string): Promise<void> {
  const run = switching.then(async () => {
    if (current) { await current.close(); current = null; }
    const raw = await adapter().projects.load(id);
    if (!raw) throw new Error('This project no longer exists.');
    loadProject(parseProject(raw));
    current = new Session();
  });
  switching = run.catch(() => {});
  return run;
}
export function closeProject(): Promise<void> {
  const run = switching.then(async () => { const s = current; if (!s) return; await s.close(); current = null; loadProject(null); });
  switching = run.catch(() => {});
  return run;
}
export { blobToDataUrl };
