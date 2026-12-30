import { useEffect, useMemo, useState } from 'react';
import { fpsValue, projectDuration } from '@ove/shared-types';
import { canExport, CONTAINER_CODECS, outputSize, RESOLUTIONS, suggestBitrate, type Container, type ExportCodec, type ExportSettings } from '@ove/render-engine';
import { RATES, toRate } from '../dashboard/NewProject';
import { cancelExport, clearFinished, enqueueExport, loadExportHistory, useExports, type ExportItem } from '../state/exports';
import { adapter } from '../state/session';
import { errorText, project, setEditor, toast } from '../state/store';
import { Button, Check, Dialog, NumberInput, Select } from '../ui/controls';

type Form = Omit<ExportSettings, 'fps' | 'range'> & { rate: string };
const PRESETS: [string, Partial<Form>][] = [
  ['Social (1080p H.264)', { container: 'mp4', codec: 'h264', height: 1080 }], ['Small file (720p H.264)', { container: 'mp4', codec: 'h264', height: 720 }],
  ['4K (H.265)', { container: 'mp4', codec: 'h265', height: 2160 }], ['Web (1080p VP9)', { container: 'webm', codec: 'vp9', height: 1080 }],
];
const NAMES: Record<ExportCodec, string> = { h264: 'H.264', h265: 'H.265 (HEVC)', av1: 'AV1', vp9: 'VP9' };

export function ExportDialog() {
  const p = project(), native = adapter().native;
  const [f, setForm] = useState<Form>({ container: 'mp4', codec: 'h264', height: 1080, rate: 'project', videoBitrate: 0, audioBitrate: 192000, includeAudio: true, hardware: 'no-preference' });
  const [ffmpeg, setFfmpeg] = useState<string[]>([]), [useNative, setNative] = useState(false), [ok, setOk] = useState<boolean | null>(null);
  const set = (x: Partial<Form>) => setForm((s) => { const n = { ...s, ...x }; if (!CONTAINER_CODECS[n.container].includes(n.codec)) n.codec = CONTAINER_CODECS[n.container][0]!; return n; });
  const size = outputSize(p, f.height), fps = f.rate === 'project' ? p.settings.fps : toRate(f.rate), auto = suggestBitrate(size.width, size.height, fpsValue(fps), f.codec), bitrate = f.videoBitrate || auto;
  const viaNative = useNative || f.container === 'avi', seconds = projectDuration(p.tracks) / fpsValue(p.settings.fps);
  useEffect(() => { void loadExportHistory(); void native?.codecs().then(setFfmpeg, () => setFfmpeg([])); }, [native]);
  useEffect(() => { let live = true; setOk(null); if (viaNative) setOk(ffmpeg.includes(f.codec)); else void canExport(f.codec, size.width, size.height, bitrate).then((v) => live && setOk(v)); return () => { live = false; }; }, [f.codec, size.width, size.height, bitrate, viaNative, ffmpeg]);
  const containers = useMemo(() => (['mp4', 'mov', 'webm', 'mkv', 'avi'] as Container[]).filter((c) => c !== 'avi' || ffmpeg.length), [ffmpeg]);
  const start = async () => { const { container, codec, height, audioBitrate, includeAudio, hardware } = f; try { await enqueueExport({ container, codec, height, audioBitrate, includeAudio, hardware, videoBitrate: bitrate, fps, range: null }, viaNative); } catch (e) { toast(errorText(e), 'error'); } };
  return (
    <Dialog title="Export video" wide onClose={() => setEditor({ exportOpen: false })}>
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <div>
          <Select label="Preset" value="" options={[['', 'Choose…'], ...PRESETS.map(([n]) => [n, n] as const)]} onChange={(n) => { const x = PRESETS.find(([k]) => k === n); if (x) set({ ...x[1], videoBitrate: 0 }); }} />
          <Select label="Resolution" value={String(f.height)} options={RESOLUTIONS.map((r) => [String(r), r === 2160 ? '4K' : `${r}p`] as const)} onChange={(v) => set({ height: +v })} />
          <Select label="Format" value={f.container} options={containers.map((c) => [c, c === 'webm' ? 'WebM' : c.toUpperCase()] as const)} onChange={(container) => set({ container })} />
          <Select label="Codec" value={f.codec} options={CONTAINER_CODECS[f.container].map((c) => [c, NAMES[c]] as const)} onChange={(codec) => set({ codec })} />
          <Select label="Frame rate" value={f.rate} options={[['project', `Project (${+fpsValue(p.settings.fps).toFixed(2)})`], ...RATES]} onChange={(rate) => set({ rate })} />
          <div className="grid grid-cols-[6rem_1fr] items-center gap-2 py-0.5"><span className="text-dim">Bitrate</span><span className="flex items-center gap-2"><NumberInput label="Video bitrate in megabits per second" value={bitrate / 1e6} min={0.1} max={400} step={0.1} onChange={(v) => set({ videoBitrate: Math.round(v * 1e6) })} />Mbps{!!f.videoBitrate && <Button variant="ghost" className="h-6 px-2 text-xs" onClick={() => set({ videoBitrate: 0 })}>Auto</Button>}</span></div>
          <Select label="Encoder" value={f.hardware} options={[['no-preference', 'Automatic'], ['prefer-hardware', 'Prefer hardware'], ['prefer-software', 'Prefer software']]} onChange={(hardware) => set({ hardware })} />
          <Check label="Include audio" checked={f.includeAudio} onChange={(includeAudio) => set({ includeAudio })} />
          {f.includeAudio && <Select label="Audio" value={String(f.audioBitrate)} options={[['96000', '96 kbps'], ['128000', '128 kbps'], ['192000', '192 kbps'], ['320000', '320 kbps']]} onChange={(v) => set({ audioBitrate: +v })} />}
          {!!ffmpeg.length && <Check label="Encode with FFmpeg" checked={viaNative} disabled={f.container === 'avi'} onChange={setNative} />}
        </div>
        <div className="flex flex-col">
          <p className="mb-1 text-2xl font-semibold tabular-nums">{size.width}×{size.height}</p>
          <p className="mb-4 text-dim tabular-nums">{seconds.toFixed(1)} s, about {((seconds * (bitrate + (f.includeAudio ? f.audioBitrate : 0))) / 8e6).toFixed(1)} MB. No watermark.</p>
          {ok === false && <p role="alert" className="mb-3 text-danger">This device cannot encode {NAMES[f.codec]} at this size. Choose another codec or a lower resolution.</p>}
          <Button variant="primary" className="h-11 w-full text-base" disabled={!ok || !seconds} onClick={start}>{seconds ? 'Choose location and export' : 'The timeline is empty'}</Button>
          <Queue />
        </div>
      </div>
    </Dialog>
  );
}

const STATUS = { queued: 'Waiting', running: '', done: 'Done', failed: 'Failed', cancelled: 'Cancelled' };
function Queue() {
  const { queue, history } = useExports(), old = history.filter((h) => !queue.some((q) => q.id === h.id)).slice(0, 6);
  const row = (q: ExportItem, live: boolean) => (
    <li key={q.id} className="py-1.5">
      <div className="flex items-center gap-2"><span className="flex-1 truncate" title={q.name}>{q.name}</span><span className={`text-xs tabular-nums ${q.status === 'failed' ? 'text-danger' : 'text-dim'}`}>{q.status === 'running' ? `${Math.round(q.progress * 100)}%` : live ? STATUS[q.status] : `${STATUS[q.status]}, ${new Date(q.finishedAt).toLocaleDateString()}`}</span>{(q.status === 'running' || q.status === 'queued') && <Button variant="ghost" className="h-6 px-2 text-xs" onClick={() => cancelExport(q.id)}>Cancel</Button>}</div>
      {q.status === 'running' && <progress aria-label={`Exporting ${q.name}`} className="h-1 w-full accent-accent" value={q.progress} max={1} />}
      {q.error && <p className="text-xs text-danger">{q.error}</p>}
    </li>
  );
  return (
    <div className="mt-5 max-h-56 overflow-y-auto" data-testid="export-queue">
      {!!queue.length && <><div className="flex items-center"><h3 className="flex-1 font-semibold">Queue</h3><Button variant="ghost" className="h-6 px-2 text-xs text-dim" onClick={clearFinished}>Clear finished</Button></div><ul>{queue.map((q) => row(q, true))}</ul></>}
      {!!old.length && <><h3 className="mt-2 font-semibold">Earlier exports</h3><ul>{old.map((q) => row(q, false))}</ul></>}
    </div>
  );
}
