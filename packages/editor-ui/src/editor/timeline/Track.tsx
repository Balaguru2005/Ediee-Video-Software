import { memo, useState } from 'react';
import { AudioLines, Eye, Film, Type, EyeOff, Lock, LockOpen, MoreHorizontal, Volume2, VolumeX } from 'lucide-react';
import { clipEnd, type Track } from '@ove/shared-types';
import { moveTrack, removeTrack, snapDelta, snapPoints, updateTrack } from '@ove/timeline-engine';
import { importFiles, placeMedia } from '../../state/media';
import * as C from '../../state/commands';
import { edit, getEditor, project, select, setEditor, useEditor } from '../../state/store';
import { IconButton } from '../../ui/controls';
import { openMenu } from '../../ui/Menu';
import { MEDIA_DRAG } from '../panels/MediaPanel';
import { HEADER, NARROW } from './Timeline';
import { ClipView } from './ClipView';

export const TrackHeader = memo(function TrackHeader({ track: t }: { track: Track }) {
  const [draft, setDraft] = useState<string | null>(null), set = (label: string, patch: Partial<Track>) => edit(label, (p) => updateTrack(p, t.id, patch));
  const save = () => { if (draft?.trim() && draft !== t.name) set('Rename track', { name: draft.trim() }); setDraft(null); };
  const tint = { video: 'bg-video', audio: 'bg-audio', text: 'bg-title' }[t.kind], Icon = { video: Film, audio: AudioLines, text: Type }[t.kind];
  return (
    <div className="sticky left-0 z-10 flex shrink-0 items-center border-r border-black/50 bg-panel pr-1 pl-2" style={{ width: HEADER }}>
      <span className={`mr-1 grid size-6 shrink-0 place-items-center rounded-md shadow-raised ${NARROW ? 'hidden' : ''} ${tint}`}><Icon size={13} aria-hidden /></span>
      <input aria-label="Track name" maxLength={200} value={draft ?? t.name} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className="h-7 min-w-0 flex-1 truncate rounded-md bg-transparent px-1 focus:bg-bg" />
      {!NARROW && <><IconButton className="size-7!" icon={t.locked ? Lock : LockOpen} active={t.locked} label={t.locked ? 'Unlock track' : 'Lock track'} onClick={() => set('Lock track', { locked: !t.locked })} />
      {t.kind !== 'audio' && <IconButton className="size-7!" icon={t.hidden ? EyeOff : Eye} active={t.hidden} label={t.hidden ? 'Show track' : 'Hide track'} onClick={() => set('Track visibility', { hidden: !t.hidden })} />}
      {t.kind !== 'text' && <IconButton className="size-7!" icon={t.muted ? VolumeX : Volume2} active={t.muted} label={t.muted ? 'Unmute track' : 'Mute track'} onClick={() => set('Mute track', { muted: !t.muted })} />}</>}
      <IconButton className={NARROW ? '' : 'size-7!'} icon={NARROW && t.locked ? Lock : NARROW && (t.hidden || t.muted) ? EyeOff : MoreHorizontal} active={NARROW && (t.locked || t.hidden || t.muted) || undefined} label={`Options for ${t.name}`} onClick={(e) => openMenu(e, [
        ...(NARROW ? [
          { label: t.locked ? 'Unlock track' : 'Lock track', onSelect: () => set('Lock track', { locked: !t.locked }) },
          ...(t.kind === 'audio' ? [] : [{ label: t.hidden ? 'Show track' : 'Hide track', onSelect: () => set('Track visibility', { hidden: !t.hidden }) }]),
          ...(t.kind === 'text' ? [] : [{ label: t.muted ? 'Unmute track' : 'Mute track', onSelect: () => set('Mute track', { muted: !t.muted }) }]), '-' as const] : []),
        { label: 'Select all clips', onSelect: () => select(t.clips.map((c) => c.id)) },
        ...(t.kind === 'audio' ? [] : [{ label: 'Move up', onSelect: () => edit('Move track', (p) => moveTrack(p, t.id, 1)) }, { label: 'Move down', onSelect: () => edit('Move track', (p) => moveTrack(p, t.id, -1)) }]),
        '-', { label: 'Delete track', danger: true, disabled: t.locked, onSelect: () => edit('Delete track', (p) => removeTrack(p, t.id)) }])} />
    </div>
  );
});

export const TrackRow = memo(function TrackRow({ track: t, width, range }: { track: Track; width: number; range: { from: number; to: number } }) {
  const z = useEditor((s) => s.pxPerFrame), [ghost, setGhost] = useState<number | null>(null);
  const at = (e: React.DragEvent) => {
    const f = Math.max(0, Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left) / z));
    return getEditor().snapping ? f + snapDelta([f], 0, snapPoints(project(), getEditor().playhead, new Set()), 10 / z).delta : f;
  };
  const accepts = (e: React.DragEvent) => !t.locked && (e.dataTransfer.types.includes(MEDIA_DRAG) || e.dataTransfer.types.includes('Files'));
  return (
    <div data-track={t.id} data-kind={t.kind} className={`relative shrink-0 bg-[#131416] ${t.locked ? 'opacity-60' : ''} ${t.hidden || t.muted ? 'saturate-50' : ''}`} style={{ width }}
      onPointerDown={(e) => { if (e.target === e.currentTarget && !e.button) select([]); }}
      onContextMenu={(e) => openMenu(e, [{ label: 'Paste', shortcut: 'Ctrl+V', disabled: !getEditor().clipboard.length, onSelect: C.paste }, { label: 'Select all', shortcut: 'Ctrl+A', onSelect: C.selectAll }])}
      onDragOver={(e) => { if (accepts(e)) { e.preventDefault(); setGhost(at(e)); } }} onDragLeave={() => setGhost(null)}
      onDrop={(e) => {
        setGhost(null);
        if (!accepts(e)) return;
        e.preventDefault(); e.stopPropagation();
        const frame = at(e), m = project().media[e.dataTransfer.getData(MEDIA_DRAG)];
        if (m) placeMedia(m, frame, t.id);
        else void importFiles([...e.dataTransfer.files]).then((ms) => ms?.reduce((f, x) => { const id = placeMedia(x, f, t.id), c = project().tracks.flatMap((y) => y.clips).find((y) => y.id === id); return c ? clipEnd(c) : f; }, frame));
        setEditor({});
      }}>
      {t.clips.filter((c) => clipEnd(c) >= range.from && c.start <= range.to).map((c) => <ClipView key={c.id} clip={c} track={t} range={range} />)}
      {ghost !== null && <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: ghost * z }} />}
    </div>
  );
});
