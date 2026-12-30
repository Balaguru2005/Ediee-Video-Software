import { create } from 'zustand';
import { AudioMixer, channelsOf, encodeWav, hasAudio } from '@ove/audio-engine';
import { exportNative, exportProject, MIME, type ExportSettings } from '@ove/render-engine';
import type { ExportSink, Project } from '@ove/shared-types';
import { adapter, createProvider } from './session';
import { errorText, project } from './store';
import { stayAwake } from '../ui/device';

export interface ExportItem { id: string; name: string; status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled'; progress: number; startedAt: number; finishedAt: number; error?: string }
interface Pending { item: ExportItem; project: Project; settings: ExportSettings; native: boolean; sink: ExportSink; locator: string; abort: AbortController }

export const useExports = create<{ queue: ExportItem[]; history: ExportItem[] }>(() => ({ queue: [], history: [] }));
const pending: Pending[] = [];
let running = false;
const patch = (id: string, p: Partial<ExportItem>) => useExports.setState((s) => ({ queue: s.queue.map((i) => (i.id === id ? { ...i, ...p } : i)) }));

/** Asks for a destination now, then renders the project exactly as it is at this moment. */
export async function enqueueExport(settings: ExportSettings, native: boolean): Promise<boolean> {
  const p = project(), name = `${p.name.replace(/[<>:"/\\|?*]+/g, '_')}.${settings.container}`, out = await adapter().createExport(name, MIME[settings.container]);
  if (!out) return false;
  const item: ExportItem = { id: crypto.randomUUID(), name: out.sink.label, status: 'queued', progress: 0, startedAt: 0, finishedAt: 0 };
  pending.push({ item, project: p, settings, native, ...out, abort: new AbortController() });
  useExports.setState((s) => ({ queue: [...s.queue, item] }));
  void drain();
  return true;
}

async function drain() {
  if (running) return;
  running = true;
  const rest = stayAwake();
  for (let job = pending.shift(); job; job = pending.shift()) {
    const { item, abort } = job, end = (status: ExportItem['status'], error?: string) => patch(item.id, { status, finishedAt: Date.now(), ...(error ? { error } : {}) });
    if (abort.signal.aborted) { await job.sink.abort().catch(() => {}); end('cancelled'); continue; }
    current = job;
    patch(item.id, { status: 'running', startedAt: Date.now() });
    const provider = createProvider(() => job!.project, () => false), mixer = new AudioMixer((l) => adapter().media.open(l));
    let last = 0;
    const base = {
      project: job.project, settings: job.settings, provider, signal: abort.signal,
      audio: hasAudio(job.project) ? (s: number, d: number) => mixer.render(job!.project, s, d) : null,
      onProgress: (n: number, total: number) => { const now = performance.now(); if (now - last > 150 || n === total) { last = now; patch(item.id, { progress: n / total }); } },
    };
    try {
      if (job.native) await exportNative({ ...base, native: adapter().native!, locator: job.locator, encodeWav: (b) => encodeWav(channelsOf(b), b.sampleRate), joinAudio: concat });
      else await exportProject({ ...base, sink: job.sink });
      end('done');
    } catch (e) { if (abort.signal.aborted) end('cancelled'); else { console.error(e); end('failed', errorText(e)); } }
    finally { await provider.store.dispose(); await mixer.invalidate(); current = null; }
    const fin = useExports.getState().queue.find((i) => i.id === item.id)!;
    useExports.setState((s) => ({ history: [fin, ...s.history].slice(0, 50) }));
    await adapter().settings.set('exportHistory', useExports.getState().history);
  }
  running = false;
  rest();
}
let current: Pending | null = null;
export function cancelExport(id: string) { [current, ...pending].find((p) => p?.item.id === id)?.abort.abort(); }
export const loadExportHistory = async () => useExports.setState({ history: (await adapter().settings.get<ExportItem[]>('exportHistory')) ?? [] });
export const clearFinished = () => useExports.setState((s) => ({ queue: s.queue.filter((i) => i.status === 'queued' || i.status === 'running') }));

function concat(parts: AudioBuffer[]): AudioBuffer {
  const a = parts[0]!, out = new AudioBuffer({ length: parts.reduce((s, b) => s + b.length, 0), numberOfChannels: 2, sampleRate: a.sampleRate });
  let at = 0;
  for (const b of parts) { for (let c = 0; c < 2; c++) out.copyToChannel(b.getChannelData(c), c, at); at += b.length; }
  return out;
}
