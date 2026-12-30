import { useEffect, useMemo, useState } from 'react';
import { AudioLines, Blocks, Import, MoreHorizontal, Plus, TriangleAlert, Type } from 'lucide-react';
import { formatTimecode, type MediaAsset } from '@ove/shared-types';
import { makeProxy, pickMedia, placeMedia, relinkMedia, removeMedia, removeProxy, saveMediaCopy, updateMedia } from '../../state/media';
import { session } from '../../state/session';
import { useEditor, useProject } from '../../state/store';
import { Button, Dialog, Empty, FIELD, IconButton, Select } from '../../ui/controls';
import { openMenu, type MenuItem } from '../../ui/Menu';

export const MEDIA_DRAG = 'application/x-ove-media';

export function useThumbs(m: MediaAsset | undefined): string[] {
  const [t, setT] = useState<string[]>([]);
  useEffect(() => { let live = true; if (m?.hasVideo) session().thumbnails(m).then((x) => live && setT(x), () => {}); return () => { live = false; }; }, [m?.locator, m?.hasVideo]);
  return t;
}

export function MediaPanel() {
  const media = useProject((p) => p.media), missing = useEditor((s) => s.missing);
  const [q, setQ] = useState(''), [kind, setKind] = useState('all'), [detail, setDetail] = useState<MediaAsset | null>(null);
  const all = useMemo(() => Object.values(media), [media]), folders = [...new Set(all.map((m) => m.folder).filter(Boolean))].sort();
  const shown = all.filter((m) => (kind === 'all' || m.kind === kind || kind === `f:${m.folder}`) && m.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="p-3">
      <Button className="mb-3 h-10 w-full" onClick={() => pickMedia()}><Import size={15} aria-hidden />Import media</Button>
      {all.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <input aria-label="Search media" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className={FIELD} />
          <Select hideLabel label="Filter media" value={kind} onChange={setKind} options={[['all', 'All media'], ['video', 'Video'], ['image', 'Images'], ['audio', 'Audio'], ['font', 'Fonts'], ['lut', 'LUTs'], ...folders.map((f) => [`f:${f}`, `Folder: ${f}`] as const)]} />
        </div>
      )}
      {!all.length && <Empty title="No media yet"><p>Import video, images or audio, or drop files anywhere in this window.</p></Empty>}
      {!!all.length && !shown.length && <Empty title="Nothing matches" />}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-x-2 gap-y-2.5">{shown.map((m) => <Item key={m.id} m={m} missing={missing.includes(m.id)} onDetail={() => setDetail(m)} />)}</ul>
      {detail && <Details m={media[detail.id] ?? detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function Item({ m, missing, onDetail }: { m: MediaAsset; missing: boolean; onDetail(): void }) {
  const [thumb] = useThumbs(missing ? undefined : m), fps = useProject((p) => p.settings.fps), usable = m.kind !== 'font' && m.kind !== 'lut' && !missing;
  const Icon = m.kind === 'audio' ? AudioLines : m.kind === 'font' ? Type : Blocks;
  const items: MenuItem[] = [
    { label: 'Add to timeline', disabled: !usable, onSelect: () => placeMedia(m) },
    { label: 'Details', onSelect: onDetail },
    '-',
    ...(m.kind === 'video' ? [m.proxyLocator ? { label: 'Remove proxy', onSelect: () => removeProxy(m.id) } : { label: 'Create proxy', disabled: missing, onSelect: () => makeProxy(m.id) }] : []),
    { label: 'Relink', onSelect: () => relinkMedia(m.id) },
    { label: 'Save a copy', disabled: missing, onSelect: () => saveMediaCopy(m) },
    '-',
    { label: 'Remove from project', danger: true, onSelect: () => removeMedia(m.id) },
  ];
  return (
    <li className="group relative min-w-0" onContextMenu={(e) => openMenu(e, items)}>
      <button type="button" draggable={usable} title={missing ? `${m.name}: file not found` : m.name} aria-label={`${m.name}${missing ? ', file not found' : ''}`}
        onDragStart={(e) => { e.dataTransfer.setData(MEDIA_DRAG, m.id); e.dataTransfer.effectAllowed = 'copy'; }} onDoubleClick={() => usable && placeMedia(m)} onKeyDown={(e) => { if (e.key === 'Enter' && usable) { e.preventDefault(); placeMedia(m); } }} onClick={(e) => { if (!usable && e.detail) onDetail(); }}
        className="block w-full text-left">
        <span className="relative grid aspect-video place-items-center overflow-hidden rounded-lg bg-bg shadow-[0_2px_8px_rgb(0_0_0_/_0.45)]">
          {missing ? <TriangleAlert className="text-danger" size={20} aria-hidden /> : thumb ? <img src={thumb} alt="" draggable={false} className="size-full object-cover" /> : <Icon className="text-dim" size={20} aria-hidden />}
          {m.durationUs > 0 && <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1.5 py-px text-xs font-medium tabular-nums">{formatTimecode((m.durationUs / 1e6) * (fps.num / fps.den), fps).slice(3, 8)}</span>}
          {m.proxyLocator && <span className="absolute top-1 left-1 rounded-sm bg-black/75 px-1 text-xs">Proxy</span>}
        </span>
        <span className="block truncate pt-1">{m.name}</span>
      </button>
      {missing ? <Button className="mt-1 h-6 w-full text-xs" onClick={() => relinkMedia(m.id)}>Relink</Button>
        : usable && <IconButton icon={Plus} label={`Add ${m.name} to timeline`} className="absolute top-1 right-1 bg-black/70 text-text opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100" onClick={() => placeMedia(m)} />}
      <IconButton icon={MoreHorizontal} label={`Options for ${m.name}`} className="absolute top-1 left-1 hidden! bg-black/70 text-text pointer-coarse:grid!" onClick={(e) => openMenu(e, items)} />
    </li>
  );
}

function Details({ m, onClose }: { m: MediaAsset; onClose(): void }) {
  const [folder, setFolder] = useState(m.folder);
  const rows = [['Type', m.kind], ['Size', `${(m.size / 1e6).toFixed(1)} MB`], m.width ? ['Picture', `${m.width}×${m.height}`] : null, m.durationUs ? ['Duration', `${(m.durationUs / 1e6).toFixed(2)} s`] : null, m.frameRate ? ['Frame rate', `${+m.frameRate.toFixed(3)} fps`] : null, m.videoCodec ? ['Video codec', m.videoCodec] : null, m.audioCodec ? ['Audio codec', m.audioCodec] : null].filter((r): r is string[] => !!r);
  return (
    <Dialog title={m.name} onClose={onClose}>
      <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-dim">{k}</dt><dd>{v}</dd></div>)}</dl>
      <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); updateMedia(m.id, { folder: folder.trim() }, 'Move media'); onClose(); }}><label className="flex-1"><span className="mb-1 block text-dim">Folder</span><input value={folder} maxLength={128} placeholder="None" onChange={(e) => setFolder(e.target.value)} className="h-8 w-full rounded-md bg-bg px-2.5" /></label><Button type="submit" variant="primary">Save</Button></form>
    </Dialog>
  );
}
