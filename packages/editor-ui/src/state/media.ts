import { produce } from 'immer';
import { ACCEPT, createProxy, probe, UnsupportedMediaError } from '@ove/media-engine';
import { createClip, usToFrames, type ImportedFile, type MediaAsset } from '@ove/shared-types';
import { insertClip } from '@ove/timeline-engine';
import { adapter, loadFonts, session } from './session';
import { edit, errorText, getEditor, project, runTask, select, setEditor, toast } from './store';

async function identify(file: ImportedFile): Promise<MediaAsset> {
  const a = adapter();
  try { return await probe(file, await a.media.open(file.locator)); }
  catch (e) {
    if (e instanceof UnsupportedMediaError && e.mayTranscode && a.native) {
      const copy = await a.native.transcode(file.locator);
      return { ...(await probe(copy, await a.media.open(copy.locator))), name: file.name };
    }
    await a.media.remove(file.locator);
    throw e;
  }
}

async function register(files: ImportedFile[], extra: Partial<MediaAsset> = {}): Promise<MediaAsset[]> {
  const out: MediaAsset[] = [];
  for (const f of files) {
    try { out.push({ ...(await identify(f)), ...extra }); } catch (e) { toast(errorText(e), 'error'); }
  }
  if (out.length) {
    edit('Import media', (p) => produce(p, (d) => { for (const m of out) d.media[m.id] = m; }));
    if (out.some((m) => m.kind === 'font')) { await loadFonts(project()); session().redraw(); }
  }
  return out;
}

export const pickMedia = (accept: string[] = ACCEPT, multiple = true) => runTask('Import', async () => register(await adapter().media.pick(accept, multiple)));
export const importFiles = (files: File[]) => runTask('Import', async (report) => {
  const out: MediaAsset[] = [];
  for (const [i, f] of files.entries()) {
    try { out.push(...(await register([await adapter().media.store(f, f.name, (x) => report((i + x) / files.length))]))); } catch (e) { toast(errorText(e), 'error'); }
  }
  return out;
});
/** Saves something the app made (voiceover, matte, still) and adds it to the library. */
export async function addGenerated(blob: Blob, name: string): Promise<MediaAsset> {
  const [m] = await register([await adapter().media.store(blob, name)], { generated: true, folder: 'Generated' });
  if (!m) throw new Error(`"${name}" could not be added.`);
  return m;
}

export const IMAGE_SECONDS = 5;
/** Puts media on the timeline, at the playhead by default. */
export function placeMedia(m: MediaAsset, at = getEditor().playhead, trackId?: string) {
  if (m.kind === 'font' || m.kind === 'lut') return;
  const fps = project().settings.fps, us = m.kind === 'image' ? IMAGE_SECONDS * 1e6 : m.durationUs;
  const clip = createClip({ kind: m.kind, name: m.name, mediaId: m.id, start: at, duration: Math.max(1, m.kind === 'image' ? usToFrames(us, fps) : Math.floor((us * fps.num) / (fps.den * 1e6) + 0.02)) });
  edit('Add clip', (p) => insertClip(p, clip, trackId));
  select([clip.id]);
  return clip.id;
}

export function removeMedia(id: string) {
  if (project().tracks.some((t) => t.clips.some((c) => c.mediaId === id || c.matteMediaId === id || c.effects.some((e) => e.lutMediaId === id) || c.text?.fontMediaId === id)))
    return toast('This media is used on the timeline. Delete those clips first.', 'error');
  edit('Remove media', (p) => produce(p, (d) => { delete d.media[id]; }));
}
export const updateMedia = (id: string, patch: Partial<MediaAsset>, label = 'Edit media') => edit(label, (p) => produce(p, (d) => { Object.assign(d.media[id]!, patch); }));

export const relinkMedia = (id: string) => runTask('Relink', async () => {
  const old = project().media[id]!, [f] = await adapter().media.pick(ACCEPT, false);
  if (!f) return;
  const m = await identify(f);
  if (m.kind !== old.kind) throw new Error(`"${old.name}" is ${old.kind}, but "${m.name}" is ${m.kind}.`);
  if (m.durationUs + 100_000 < old.durationUs) toast('The new file is shorter, so some clips may hold on their last frame.');
  updateMedia(id, { ...m, id, name: m.name, folder: old.folder, proxyLocator: null }, 'Relink media');
  await session().mediaChanged(old.locator);
});

export const makeProxy = (id: string) => runTask('Create proxy', async (report, signal) => {
  const m = project().media[id]!, blob = await createProxy(await adapter().media.open(m.locator), report, signal);
  signal.throwIfAborted();
  const f = await adapter().media.store(blob, `proxy-${m.name.replace(/\.\w+$/, '')}.${blob.type.split('/')[1]}`);
  updateMedia(id, { proxyLocator: f.locator }, 'Create proxy');
});
export async function removeProxy(id: string) {
  const l = project().media[id]!.proxyLocator;
  updateMedia(id, { proxyLocator: null }, 'Remove proxy');
  if (l) await session().mediaChanged(l);
}

export const saveMediaCopy = (m: MediaAsset) => runTask(`Save ${m.name}`, async (report, signal) => {
  const src = await adapter().media.open(m.locator), out = await adapter().createExport(m.name, m.mimeType || 'application/octet-stream');
  if (!out) return;
  try {
    for (let at = 0; at < src.size; at += 4 * 2 ** 20) { signal.throwIfAborted(); await out.sink.write(await src.read(at, Math.min(src.size, at + 4 * 2 ** 20)), at); report(at / src.size); }
    await out.sink.close();
  } catch (e) { await out.sink.abort(); throw e; }
});

export async function saveText(name: string, mime: string, text: string) {
  const out = await adapter().createExport(name, mime);
  if (!out) return;
  await out.sink.write(new TextEncoder().encode(text), 0);
  await out.sink.close();
  toast(`Saved ${out.sink.label}`);
}
export const setProxies = (useProxies: boolean) => setEditor({ useProxies });

export const PACK = 'Pack: ', PACK_FILES = /\.(cube|png|webp|jpe?g|gif|ttf|otf|woff2?)$/i;
/** Loads a folder of filters (.cube), stickers (images) and fonts into this project, as one undo step. */
export const importPack = () => runTask('Import pack', async (report, signal) => {
  const all = await new Promise<File[]>((res) => { const i = Object.assign(document.createElement('input'), { type: 'file', webkitdirectory: true }); i.onchange = () => res([...(i.files ?? [])]); i.oncancel = () => res([]); i.click(); });
  if (!all.length) return;
  const files = all.filter((f) => PACK_FILES.test(f.name));
  if (!files.length) throw new Error('This folder has no .cube, image or font files.');
  if (files.length > 500) throw new Error(`This folder has ${files.length} usable files. Import at most 500 at a time.`);
  const stored: ImportedFile[] = [];
  try { for (const [i, f] of files.entries()) { signal.throwIfAborted(); stored.push(await adapter().media.store(f, f.name)); report(i / files.length); } }
  catch (e) { for (const f of stored) await adapter().media.remove(f.locator); throw e; }
  const folder = (PACK + (files[0]!.webkitRelativePath.split('/')[0] || 'Imported')).slice(0, 128), out = await register(stored, { folder });
  const n = (k: MediaAsset['kind']) => out.filter((m) => m.kind === k).length;
  toast(`Added ${n('lut')} filters, ${n('image')} stickers and ${n('font')} fonts${all.length > files.length ? `; skipped ${all.length - files.length} other files` : ''}.`);
});
