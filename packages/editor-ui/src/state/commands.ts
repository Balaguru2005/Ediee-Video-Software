import * as T from '@ove/timeline-engine';
import { channelsOf, dsp, toMono } from '@ove/audio-engine';
import { SceneDetector, scanFrames, Stabilizer } from '@ove/media-engine';
import { clipEnd, clipSourceSpanUs, createClip, defaultText, fpsValue, frameAtSource, framesToSeconds, newId, secondsToFrames, sourceTimeUs, usToFrames, type Clip, type MediaAsset, type Project, type TextStyle } from '@ove/shared-types';
import { addGenerated, pickMedia, saveText } from './media';
import { stickerUrl, type StickerDef } from '../stickers';
import { templateClips, type TextTemplate } from '../templates';
import { adapter, session } from './session';
import { duration, edit, getEditor, project, runTask, select, setEditor, toast } from './store';

export const selected = (): Clip[] => getEditor().selection.flatMap((id) => T.findClip(project(), id)?.clip ?? []);
const need = (n = 1): Clip[] | null => { const s = selected(); if (s.length >= n) return s; toast(n === 1 ? 'Select a clip first.' : `Select ${n} clips first.`); return null; };

export const split = () => { const s = getEditor(); edit('Split', (p) => T.splitAt(p, s.playhead, s.selection.filter((id) => { const c = T.findClip(p, id)?.clip; return c && c.start < s.playhead && clipEnd(c) > s.playhead; }))); };
export const remove = (ripple = getEditor().ripple) => { if (need()) edit(ripple ? 'Ripple delete' : 'Delete', (p) => T.deleteClips(p, getEditor().selection, ripple)); };
export const duplicate = () => { let ids: string[] = []; if (!need()) return; edit('Duplicate', (p) => { const r = T.duplicateClips(p, getEditor().selection); ids = r.ids; return r.project; }); select(ids); };
export const copy = () => { const p = project(); if (getEditor().selection.length) setEditor({ clipboard: T.expandGroups(p, getEditor().selection).flatMap((id) => { const f = T.findClip(p, id); return f ? [{ clip: f.clip, trackId: f.track.id }] : []; }) }); };
export const cut = () => { copy(); if (getEditor().selection.length) edit('Cut', (p) => T.deleteClips(p, getEditor().selection)); };
export const paste = () => { let ids: string[] = []; edit('Paste', (p) => { const r = T.pasteClips(p, getEditor().clipboard, getEditor().playhead); ids = r.ids; return r.project; }); if (ids.length) select(ids); };
export const selectAll = () => select(project().tracks.flatMap((t) => (t.locked ? [] : t.clips.map((c) => c.id))));
export const group = () => { if (need(2)) edit('Group', (p) => T.groupClips(p, getEditor().selection)); };
export const ungroup = () => edit('Ungroup', (p) => T.ungroupClips(p, getEditor().selection));
export const join = () => { if (!need(2)) return; const before = project(); edit('Join', (p) => T.joinClips(p, getEditor().selection)); if (before === project()) toast('Only neighbouring clips that continue the same source can be joined.'); };
export const detachAudio = () => { const [c] = need() ?? []; if (c) edit('Detach audio', (p) => T.detachAudio(p, c.id)); };
export const addMarker = () => edit('Add marker', (p) => T.addMarker(p, { id: newId(), frame: getEditor().playhead, label: '', color: '#e8b13d' }));
/** Moves an edge of the selected clip to the playhead. */
export const trimToPlayhead = (edge: 'start' | 'end') => { const [c] = need() ?? [], { playhead, ripple } = getEditor(); if (c) edit('Trim', (p) => T.trimClip(p, c.id, edge, playhead - (edge === 'start' ? c.start : clipEnd(c)), ripple)); };
export const editSelected = (label: string, fn: Parameters<typeof T.editClips>[2], key: string | null = null) => edit(label, (p) => T.editClips(p, getEditor().selection, fn), key);

export function jump(dir: -1 | 1) {
  const p = project(), at = getEditor().playhead, pts = T.snapPoints(p, 0, new Set()).sort((a, b) => a - b);
  session().seek((dir > 0 ? pts.find((x) => x > at) : pts.findLast((x) => x < at)) ?? (dir > 0 ? duration() : 0));
}

export function addText(patch: Partial<TextStyle> = {}, name = 'Text', y = 0) {
  const p = project(), k = Math.min(p.settings.width, p.settings.height) / 1080, base = { ...defaultText(), ...patch };
  const clip = createClip({ kind: 'text', name, start: getEditor().playhead, duration: secondsToFrames(4, p.settings.fps) });
  clip.text = { ...base, fontSize: Math.round(base.fontSize * k) };
  clip.transform.y = Math.round(y * p.settings.height);
  edit('Add text', (q) => T.insertClip(q, clip));
  select([clip.id]);
}

/** Draws the sticker to a transparent PNG once per project, then puts it above any footage at the playhead. */
export const addSticker = (s: StickerDef) => runTask('Add sticker', async () => {
  const file = `Sticker ${s.name}.png`;
  let m = Object.values(project().media).find((x) => x.generated && x.name === file);
  if (!m) {
    const img = new Image(), canvas = document.createElement('canvas');
    img.src = stickerUrl(s);
    await img.decode();
    canvas.width = canvas.height = 800;
    canvas.getContext('2d')!.drawImage(img, 0, 0, 800, 800);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('The sticker could not be drawn.');
    m = await addGenerated(blob, file);
  }
  placeSticker(m, s.name);
});

/** Puts a clip on the lowest track of its kind that is above everything playing at that time. */
function placeAbove(p: Project, clip: Clip): Project {
  const kind = clip.kind === 'text' ? 'text' : 'video', busy = p.tracks.findLastIndex((t) => t.kind === kind && !T.isFree(t, clip.start, clip.duration));
  const free = p.tracks.find((t, i) => i > busy && t.kind === kind && !t.locked && !t.hidden);
  if (free) return T.insertClip(p, clip, free.id);
  const n = T.addTrack(p, kind, busy < 0 ? undefined : busy + 1);
  return T.insertClip(n.project, clip, n.trackId);
}
export function placeSticker(m: MediaAsset, name = m.name.replace(/\.\w+$/, '')) {
  const clip = createClip({ kind: 'image', name, mediaId: m.id, start: getEditor().playhead, duration: secondsToFrames(3, project().settings.fps) });
  clip.transform.scale = 0.35;
  edit('Add sticker', (p) => placeAbove(p, clip));
  select([clip.id]);
}
export function addEffectLayer() {
  const clip = createClip({ kind: 'image', name: 'Effect layer', adjustment: true, start: getEditor().playhead, duration: secondsToFrames(5, project().settings.fps) });
  edit('Add effect layer', (p) => placeAbove(p, clip));
  select([clip.id]);
}
export function addTemplate(t: TextTemplate) {
  const made = templateClips(t, project().settings, getEditor().playhead);
  edit('Add text template', (p) => made.reduce(placeAbove, p));
  select(made.map((c) => c.id));
}
export function applyRamp(name: string) {
  const c = selected().find((x) => x.kind === 'video');
  if (!c) return toast('Select a video clip first.');
  const before = project();
  edit('Speed ramp', (p) => T.rampSpeed(p, c.id, T.RAMPS[name]!));
  if (project() === before) return toast('This clip is too short or its track is locked.', 'error');
}

export const CAPTION_LOOKS: Record<string, Partial<TextStyle>> = {
  'Glow word': { highlight: 'color', highlightColor: '#ffd166', backgroundOpacity: 0 }, 'Boxed word': { highlight: 'box', highlightColor: '#e4572e', backgroundOpacity: 0 },
  'Growing word': { highlight: 'pop', highlightColor: '#5ef2b0', backgroundOpacity: 0 }, 'Single word': { highlight: 'only', backgroundOpacity: 0 },
  'Plain captions': { highlight: 'none', backgroundOpacity: 0 },
};
const trackClips = (id: string) => project().tracks.find((t) => t.id === id)?.clips.map((c) => c.id) ?? [];
export const styleCaptions = (trackId: string, look: string) => edit('Caption style', (p) => T.editClips(p, trackClips(trackId), (c) => { if (c.text) Object.assign(c.text, CAPTION_LOOKS[look]); }));
export function shortCaptions(trackId: string) {
  const n = trackClips(trackId).length;
  edit('Shorten captions', (p) => T.splitCaptions(p, trackId));
  toast(trackClips(trackId).length > n ? `Now ${trackClips(trackId).length} short captions.` : 'These captions are already short.');
}

/** Puts the cut-out person on their own layer, with the full picture still playing behind. */
export function separateSubject() {
  const c = selected().find((x) => x.matteMediaId);
  if (!c) return toast('Cut out the person first, then separate them.');
  const groupId = c.groupId ?? newId(), top: Clip = { ...structuredClone(c), id: newId(), name: `${c.name} subject`, groupId, matteEnabled: true, transitionIn: null, transitionOut: null };
  top.audio.muted = true;
  edit('Separate subject', (p) => placeAbove(T.editClips(p, [c.id], (d) => { d.matteEnabled = false; d.groupId = groupId; }), top));
  select([top.id]);
  setEditor({ leftTab: 'effects' });
  toast('The subject is on its own layer. Add an effect from the Body group.');
}

export const freezeFrame = () => runTask('Freeze frame', async () => {
  const p = project(), at = getEditor().playhead, c = selected().find((x) => x.kind === 'video' && x.start <= at && clipEnd(x) > at);
  if (!c) throw new Error('Select a video clip under the playhead.');
  const m = p.media[c.mediaId!]!, img = await addGenerated(await session().still(m, sourceTimeUs(c, at - c.start, p.settings.fps)), `Freeze ${m.name}.png`);
  edit('Freeze frame', (q) => T.insertFreezeFrame(q, c.id, at, img.id, secondsToFrames(2, q.settings.fps)));
});

async function findBeats(): Promise<{ clip: Clip; bpm: number; frames: number[] }> {
  const with_ = selected().filter((x) => x.mediaId && project().media[x.mediaId]?.hasAudio), c = with_.find((x) => x.kind === 'audio') ?? with_[0];
  if (!c) throw new Error('Select a clip with sound.');
  if (c.reversed) throw new Error('Beats cannot be found in a reversed clip.');
  const p = project(), pcm = await session().mixer.decode(p.media[c.mediaId!]!, c.sourceInUs / 1e6, (c.sourceInUs + clipSourceSpanUs(c, p.settings.fps)) / 1e6);
  if (!pcm) throw new Error('This audio could not be read.');
  const r = await dsp.beats(toMono(pcm.channels), pcm.rate);
  if (!r.beats.length) throw new Error('No steady beat was found.');
  return { clip: c, bpm: r.bpm, frames: [...new Set(r.beats.map((b) => c.start + Math.round(frameAtSource(c, c.sourceInUs + b * 1e6, p.settings.fps))))].filter((f) => f < clipEnd(c)) };
}
export const detectBeats = () => runTask('Detect beats', async () => {
  const { bpm, frames } = await findBeats();
  edit('Beat markers', (q) => frames.reduce((a, frame, i) => (a.markers.some((m) => m.frame === frame) ? a : T.addMarker(a, { id: newId(), frame, label: i ? '' : `${bpm} BPM`, color: '#5bb5a2' })), q));
  toast(`Found ${bpm} BPM. Clips now snap to the beat markers.`);
});
export const cutToBeat = (every: number) => runTask('Cut to the beat', async () => {
  const music = selected().find((c) => c.kind === 'audio'), ids = selected().filter((c) => c.kind === 'video' || c.kind === 'image').map((c) => c.id);
  if (!music || !ids.length) throw new Error('Select the music clip and the video or image clips to cut.');
  const { bpm, frames } = await findBeats(), q = T.cutToBeats(project(), ids, frames, every);
  if (!q) throw new Error('Put the clips on one unlocked track, with nothing else beside the music.');
  edit('Cut to the beat', () => q);
  toast(`Cut ${ids.length} clips to ${bpm} BPM.`);
});

/** Lines up the second selected clip with the first by comparing their sound. */
export const syncAudio = () => runTask('Synchronize', async () => {
  const [a, b] = selected().filter((c) => c.mediaId && project().media[c.mediaId]?.hasAudio);
  if (!a || !b) throw new Error('Select two clips that recorded the same sound.');
  const p = project(), take = async (c: Clip) => { const r = await session().mixer.decode(p.media[c.mediaId!]!, c.sourceInUs / 1e6, c.sourceInUs / 1e6 + Math.min(120, framesToSeconds(c.duration, p.settings.fps))); if (!r) throw new Error('This audio could not be read.'); return r; };
  const [x, y] = await Promise.all([take(a), take(b)]);
  if (x.rate !== y.rate) y.channels = await dsp.process(y.channels, y.rate, { speed: 1, pitch: 0, noise: 0, reversed: false });
  const mx = toMono(x.channels), my = toMono(y.channels), rate = 8000;
  const down = (s: Float32Array, r: number) => Float32Array.from({ length: Math.floor((s.length * rate) / r) }, (_, i) => s[Math.floor((i * r) / rate)]!);
  const off = await dsp.offset(down(mx, x.rate), down(my, y.rate), rate), target = a.start + secondsToFrames(off, p.settings.fps);
  const before = project();
  edit('Synchronize', (q) => T.moveClips(q, [b.id], target - b.start));
  if (project() === before && target !== b.start) throw new Error('There is no room to move the second clip. Put it on its own track.');
  toast('Clips are in sync.');
});

const videoClip = () => { const c = selected().find((x) => x.kind === 'video'); if (!c) throw new Error('Select a video clip.'); return { c, m: project().media[c.mediaId!]! }; };

export const stabilize = (strength = 0.5) => runTask('Stabilize', async (report, signal) => {
  const { c, m } = videoClip(), p = project(), s = new Stabilizer(), fps = Math.min(30, m.frameRate || 30);
  await scanFrames(session().provider.store, m, c.sourceInUs, c.sourceInUs + clipSourceSpanUs(c, p.settings.fps), fps, (f) => s.add(f), report, signal);
  const r = s.result(Math.round(fps * (0.2 + strength)));
  edit('Stabilize', (q) => T.editClips(q, [c.id], (d) => { d.stabilization = { enabled: true, ...r }; }));
});

export const detectScenes = (sensitivity = 0.5) => runTask('Detect scenes', async (report, signal) => {
  const { c, m } = videoClip(), p = project(), d = new SceneDetector(), fps = fpsValue(p.settings.fps);
  if (c.reversed) throw new Error('Scene detection does not support reversed clips.');
  await scanFrames(session().provider.store, m, c.sourceInUs, c.sourceInUs + clipSourceSpanUs(c, p.settings.fps), Math.min(15, m.frameRate || 15), (f) => d.add(f), report, signal);
  const cuts = d.cuts(sensitivity).map((us) => c.start + Math.round(frameAtSource(c, us, p.settings.fps))).filter((f) => f > c.start && f < clipEnd(c));
  if (!cuts.length) return toast('No scene changes were found.');
  edit('Split at scenes', (q) => cuts.reduce((a, f) => { const t = T.findClip(q, c.id)!.track.id, id = a.tracks.find((x) => x.id === t)!.clips.find((x) => x.start < f && clipEnd(x) > f)?.id; return id ? T.splitAt(a, f, [id]) : a; }, q));
  toast(`Split into ${cuts.length + 1} scenes. (${Math.round(cuts[0]! / fps)}s is the first cut.)`);
});

export const importSrt = async () => {
  const f = await new Promise<File | null>((res) => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.srt,.vtt' }); i.onchange = () => res(i.files?.[0] ?? null); i.oncancel = () => res(null); i.click(); });
  if (f) await runTask('Import subtitles', async () => { const cues = T.parseSrt(await f.text()); edit('Import subtitles', (p) => T.addTrackWithClips(p, 'text', 'Subtitles', T.cuesToClips(cues, p.settings.fps, p.settings))); });
};
export const exportSrt = (trackId: string) => runTask('Export subtitles', async () => {
  const p = project(), cues = T.clipsToCues(p.tracks.find((t) => t.id === trackId)?.clips ?? [], p.settings.fps);
  if (!cues.length) throw new Error('This track has no text.');
  await saveText(`${p.name}.srt`, 'application/x-subrip', T.formatSrt(cues));
});
export const importLut = async () => { const [m] = (await pickMedia(['.cube'], false)) ?? []; return m; };
export const importFont = async () => { const [m] = (await pickMedia(['.ttf', '.otf', '.woff', '.woff2'], false)) ?? []; return m; };

let recorder: { stop(): void } | null = null;
/** Records the microphone; the take lands on an audio track where recording began. */
export async function toggleRecording(onState: (recording: boolean) => void) {
  if (recorder) return recorder.stop();
  await runTask('Voiceover', async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).catch(() => { throw new Error('Microphone access was not allowed.'); });
    const r = new MediaRecorder(stream, { audioBitsPerSecond: 192_000 }), chunks: Blob[] = [], at = getEditor().playhead;
    r.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise<void>((res) => { r.onstop = () => res(); });
    recorder = { stop: () => r.stop() };
    r.start(1000);
    onState(true);
    if (at < duration() - 1) void session().play();
    await done;
    session().pause();
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
    onState(false);
    const type = r.mimeType.split(';')[0]!, m = await addGenerated(new Blob(chunks, { type }), `Voiceover ${new Date().toLocaleTimeString().replace(/[^\w]+/g, '-')}.${type.split('/')[1]}`);
    const clip = createClip({ kind: 'audio', name: m.name, mediaId: m.id, start: at, duration: Math.max(1, usToFrames(m.durationUs, project().settings.fps)) });
    edit('Add voiceover', (p) => { const t = p.tracks.find((x) => x.kind === 'audio' && !x.locked && T.isFree(x, at, clip.duration)); if (t) return T.insertClip(p, clip, t.id); const n = T.addTrack(p, 'audio'); return T.insertClip(n.project, clip, n.trackId); });
  });
  recorder = null;
  onState(false);
}
export { adapter, channelsOf };
export const lastFrame = () => Math.max(0, duration() - 1);
