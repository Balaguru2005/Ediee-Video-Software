import { produce } from 'immer';
import { create } from 'zustand';
import { deleteModel, downloadModel, hasFastGpu, isInstalled, mainSubject, MatteWriter, MODELS, ObjectTracker, runAi, simplify, smooth, spokenLanguage, stopAi, THANGLISH, toCues, toThanglish, type Detection, type TrackPoint } from '@ove/ai-engine';
import { encodeWav, resampleTo, toMono } from '@ove/audio-engine';
import { buildFrameGraph } from '@ove/render-engine';
import { clipEnd, clipSourceSpanUs, createClip, frameAtSource, framesToSeconds, framesToUs, sourceTimeUs, usToFrames, type Clip, type Keyframe, type MediaAsset } from '@ove/shared-types';
import { addTrack, addTrackWithClips, cuesToClips, editClips, insertClip } from '@ove/timeline-engine';
import { selected } from './commands';
import { addGenerated } from './media';
import { adapter, createProvider, session } from './session';
import { edit, getEditor, project, runTask, toast } from './store';
import { isTouch } from '../ui/device';

export const useModels = create<{ installed: string[]; gpu: boolean; ready: boolean }>(() => ({ installed: [], gpu: false, ready: false }));
export async function refreshModels() {
  const gpu = await hasFastGpu(), on = await Promise.all(MODELS.map((m) => isInstalled(m.id)));
  useModels.setState({ gpu, installed: MODELS.filter((_, i) => on[i]).map((m) => m.id), ready: true });
}
export const installModel = (id: string) => runTask(`Download ${MODELS.find((m) => m.id === id)!.name}`, async (report, signal) => { await downloadModel(id, report, signal); await refreshModels(); });
export async function uninstallModel(id: string) { stopAi(); await deleteModel(id); await refreshModels(); }

const video = (): { c: Clip; m: MediaAsset } => { const c = selected().find((x) => x.kind === 'video'); if (!c) throw new Error('Select a video clip.'); return { c, m: project().media[c.mediaId!]! }; };

/** Visits source frames of a clip at `fps` with an ImageData no larger than `max` on its long side. */
async function visit(c: Clip, m: MediaAsset, fps: number, max: number, fn: (img: ImageData, us: number) => Promise<void>, report: (f: number) => void, signal: AbortSignal) {
  const provider = createProvider(project, () => false), from = c.sourceInUs, to = Math.min(m.durationUs, from + clipSourceSpanUs(c, project().settings.fps));
  try {
    for (let t = from; t < to; t += 1e6 / fps) { signal.throwIfAborted(); const img = await grab(provider.store, m, Math.round(t), max); await fn(img, Math.round(t)); report((t - from) / (to - from)); }
  } finally { await provider.store.dispose(); }
}
async function grab(store: ReturnType<typeof createProvider>['store'], m: MediaAsset, us: number, max: number): Promise<ImageData> {
  const p = await store.frame(m.id, us, 'ai');
  if (!p) throw new Error('This media could not be read.');
  const k = Math.min(1, max / Math.max(p.width, p.height)), g = new OffscreenCanvas(Math.round(p.width * k), Math.round(p.height * k)).getContext('2d')!;
  g.drawImage(p.source as CanvasImageSource, 0, 0, g.canvas.width, g.canvas.height);
  p.release();
  return g.getImageData(0, 0, g.canvas.width, g.canvas.height);
}

export const autoSubtitles = (model: string, language: string) => runTask('Create subtitles', async (report, signal) => {
  report(0);
  const p = project(), c = selected().find((x) => x.mediaId && p.media[x.mediaId]?.hasAudio);
  if (!c) throw new Error('Select a clip with speech.');
  if (c.reversed) throw new Error('Speech cannot be recognized in a reversed clip.');
  const pcm = await session().mixer.decode(p.media[c.mediaId!]!, c.sourceInUs / 1e6, (c.sourceInUs + clipSourceSpanUs(c, p.settings.fps)) / 1e6);
  if (!pcm) throw new Error('This audio could not be read.');
  const mono = toMono(pcm.channels), seg = await runAi('transcribe', [model, resampleTo(mono, Math.round((mono.length * 16000) / pcm.rate)), spokenLanguage(language)], report, signal);
  // A phone needs the memory back for video; a computer keeps the model ready for the next clip.
  if (isTouch()) stopAi();
  const at = (s: number) => Math.round(framesToSeconds(c.start + frameAtSource(c, c.sourceInUs + s * 1e6, p.settings.fps), p.settings.fps) * 1e6), cues = toCues(language === THANGLISH ? seg.map((s) => ({ ...s, text: toThanglish(s.text) })) : seg).map((s) => ({ startUs: at(s.start), endUs: at(s.end), text: s.text }));
  if (!cues.length) throw new Error('No speech was recognized.');
  edit('Automatic subtitles', (q) => addTrackWithClips(q, 'text', 'Subtitles', cuesToClips(cues, q.settings.fps, q.settings)));
  toast(`Added ${cues.length} subtitles. Check them under Text before exporting.`);
});

const TAMIL = /[\u0b80-\u0bff]/;
export const hasTamil = (clips: readonly Clip[]) => clips.some((c) => TAMIL.test(c.text?.content ?? ''));
/** Rewrites a track's Tamil-letter subtitles as Thanglish, as one undo step. */
export const thanglishTrack = (trackId: string) => edit('Convert to Thanglish', (p) => editClips(p, p.tracks.find((t) => t.id === trackId)!.clips.filter((c) => hasTamil([c])).map((c) => c.id), (d) => { d.text!.content = toThanglish(d.text!.content); }));

export const removeBackground = () => runTask('Remove background', async (report, signal) => {
  const c = selected().find((x) => x.kind === 'video' || x.kind === 'image');
  if (!c) throw new Error('Select a video or image clip.');
  const m = project().media[c.mediaId!]!, gpu = useModels.getState().gpu, still = c.kind === 'image', fps = still ? 1 : Math.min(30, m.frameRate || 30), k = Math.min(1, 512 / Math.min(m.width, m.height));
  const w = new MatteWriter(m.width * k, m.height * k);
  await w.start();
  try {
    if (still) { const a = await runAi('matte', [gpu, await grab(session().provider.store, m, 0, 1024)], undefined, signal); await w.add(a.alpha, a.width, a.height, 0, 1); }
    else await visit(c, m, fps, 1024, async (img, us) => { const a = await runAi('matte', [gpu, img], undefined, signal); await w.add(a.alpha, a.width, a.height, us / 1e6, 1 / fps); }, report, signal);
  } catch (e) { await w.cancel(); throw e; }
  const matte = await addGenerated(await w.finish(), `Matte ${m.name.replace(/\.\w+$/, '')}.mkv`);
  edit('Remove background', (p) => editClips(p, [c.id], (d) => { d.matteMediaId = matte.id; d.matteEnabled = true; }));
});

export const findObjects = () => runTask('Find objects', async (_r, signal): Promise<Detection[]> => {
  const { c, m } = video(), at = Math.min(clipEnd(c) - 1, Math.max(c.start, getEditor().playhead));
  const d = await runAi('detect', [await grab(session().provider.store, m, sourceTimeUs(c, at - c.start, project().settings.fps), 800), FIND_EDGE], undefined, signal);
  if (!d.length) toast('Nothing was recognized in this frame. Try another moment.');
  return d.sort((a, b) => b.score - a.score).slice(0, 12);
});

// Measured: 320 is about four times faster than 512 and separates neighbours better. Tiny objects may be missed.
const FIND_EDGE = 384, TRACK_EDGE = 320;
/** Tracks one object through the clip; `target` null means the main subject. */
async function track(c: Clip, m: MediaAsset, target: Detection | null, report: (f: number) => void, signal: AbortSignal): Promise<TrackPoint[]> {
  if (c.reversed) throw new Error('Tracking does not support reversed clips.');
  const seen: { us: number; d: Detection[] }[] = [];
  await visit(c, m, 6, 640, async (img, us) => { seen.push({ us, d: await runAi('detect', [img, TRACK_EDGE], undefined, signal) }); }, report, signal);
  const at = target ? sourceTimeUs(c, Math.max(0, getEditor().playhead - c.start), project().settings.fps) : -1;
  let start = target ? seen.reduce((b, s, i) => (Math.abs(s.us - at) < Math.abs(seen[b]!.us - at) ? i : b), 0) : 0, seed = target;
  if (!seed) { start = seen.findIndex((s) => mainSubject(s.d)); seed = start < 0 ? null : mainSubject(seen[start]!.d); }
  if (!seed) throw new Error('No clear subject was found.');
  // The chosen moment may be mid-clip, so follow the object both ways from there.
  const fwd = new ObjectTracker(seed.label, seed.box), back = new ObjectTracker(seed.label, seed.box);
  seen.slice(start).forEach((s) => fwd.add(s.us, s.d));
  seen.slice(0, start).reverse().forEach((s) => back.add(s.us, s.d));
  const pts = [...back.points.reverse(), ...fwd.points];
  if (pts.length < 2) throw new Error('The object could not be followed.');
  return pts;
}
const toKeys = (pts: { t: number; v: number }[], sigma: number, tol: number): Keyframe[] => { const out = new Map<number, Keyframe>(); for (const k of simplify(smooth(pts, sigma), tol)) out.set(Math.round(k.t), { frame: Math.round(k.t), value: Math.round(k.v * 10) / 10, easing: 'linear' }); return [...out.values()]; };
const relFrame = (c: Clip, us: number) => Math.round(frameAtSource(c, us, project().settings.fps));

export const smartReframe = () => runTask('Smart reframe', async (report, signal) => {
  const { c, m } = video(), { width: W, height: H, fps } = project().settings, pts = await track(c, m, null, report, signal), k = Math.max(W / m.width, H / m.height), fw = m.width * k, fh = m.height * k, sec = usToFrames(1e6, fps);
  const axis = (size: number, frame: number, mid: (p: TrackPoint) => number) => pts.map((p) => ({ t: relFrame(c, p.timeUs), v: Math.max(-(size - frame) / 2, Math.min((size - frame) / 2, (0.5 - mid(p)) * size)) }));
  const x = toKeys(axis(fw, W, (p) => p.box.x + p.box.w / 2), sec * 0.6, W * 0.004), y = toKeys(axis(fh, H, (p) => p.box.y + p.box.h * 0.4), sec * 0.6, H * 0.004);
  edit('Smart reframe', (q) => editClips(q, [c.id], (d) => { d.transform.fit = 'cover'; Object.assign(d.transform, { scale: 1, scaleX: 1, scaleY: 1, rotation: 0 }); d.keyframes.x = x; d.keyframes.y = y; delete d.keyframes.scale; delete d.keyframes.rotation; }));
});

export const followObject = (target: Detection) => runTask('Track object', async (report, signal) => {
  const { c, m } = video(), o = selected().find((x) => x.kind === 'text' || x.kind === 'image');
  if (!o) throw new Error('Also select the text or image that should follow the object (Shift-click it).');
  const pts = await track(c, m, target, report, signal), p = project(), sec = usToFrames(1e6, p.settings.fps), only = { ...p, tracks: p.tracks.map((t) => ({ ...t, hidden: false, clips: t.clips.filter((x) => x.id === c.id).map((x) => ({ ...x, transitionIn: null, transitionOut: null })) })) };
  const at = pts.flatMap((q) => {
    const f = c.start + relFrame(c, q.timeUs), g = buildFrameGraph(only, f)[0];
    if (g?.kind !== 'clip') return [];
    const l = g.layer, cr = c.transform.crop, u = ((q.box.x + q.box.w / 2 - cr.left) / (1 - cr.left - cr.right) - 0.5) * l.width * (c.transform.flipH ? -1 : 1), v = ((q.box.y - cr.top) / (1 - cr.top - cr.bottom) - 0.5) * l.height * (c.transform.flipV ? -1 : 1), a = (l.rotation * Math.PI) / 180;
    return [{ t: f - o.start, x: l.x + u * Math.cos(a) - v * Math.sin(a), y: l.y + u * Math.sin(a) + v * Math.cos(a) }];
  });
  edit('Follow object', (q) => editClips(q, [o.id], (d) => { d.keyframes.x = toKeys(at.map((z) => ({ t: z.t, v: z.x })), sec * 0.12, 2); d.keyframes.y = toKeys(at.map((z) => ({ t: z.t, v: z.y })), sec * 0.12, 2); }));
});

export const narrate = (text: string, voice: string, speed: number) => runTask('Create narration', async (report, signal) => {
  const r = await runAi('speak', [text, voice, speed], report, signal), m = await addGenerated(new Blob([encodeWav([r.audio], r.rate)], { type: 'audio/wav' }), `Narration ${text.trim().slice(0, 24).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}.wav`);
  const clip = createClip({ kind: 'audio', name: m.name, mediaId: m.id, start: getEditor().playhead, duration: Math.max(1, Math.floor((m.durationUs + 1000) / framesToUs(1, project().settings.fps))) });
  edit('Add narration', (p) => { const n = p.tracks.find((t) => t.name === 'Narration' && t.kind === 'audio' && !t.locked); if (n) return insertClip(p, clip, n.id); const a = addTrack(p, 'audio'); return insertClip(produce(a.project, (d) => { d.tracks.find((t) => t.id === a.trackId)!.name = 'Narration'; }), clip, a.trackId); });
});

export const enhanceImage = () => runTask('Enhance image', async (report, signal) => {
  const c = selected().find((x) => x.kind === 'image');
  if (!c) throw new Error('Select an image clip.');
  const m = project().media[c.mediaId!]!;
  if (Math.max(m.width, m.height) > 2048) throw new Error('This image is already large. Enhancing works on images up to 2048 pixels.');
  const r = await runAi('upscale', [await grab(session().provider.store, m, 0, 2048)], report, signal), cv = new OffscreenCanvas(r.width, r.height);
  cv.getContext('2d')!.putImageData(r, 0, 0);
  const n = await addGenerated(await cv.convertToBlob({ type: 'image/png' }), `${m.name.replace(/\.\w+$/, '')} 2x.png`);
  edit('Enhance image', (p) => editClips(p, [c.id], (d) => { d.mediaId = n.id; d.name = n.name; }));
});
export { adapter };
