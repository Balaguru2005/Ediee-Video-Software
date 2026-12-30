import { memo, useEffect, useRef } from 'react';
import { PEAKS_PER_SECOND } from '@ove/media-engine';
import { clipEnd, clipSourceSpanUs, warpAt, type Clip, type MediaAsset, type Project, type Track } from '@ove/shared-types';
import { expandGroups, moveClips, snapDelta, snapPoints, trimClip, findClip } from '@ove/timeline-engine';
import * as C from '../../state/commands';
import { session } from '../../state/session';
import { edit, finishGesture, getEditor, project, select, useEditor, useProject } from '../../state/store';
import { openMenu, type MenuItem } from '../../ui/Menu';
import { useThumbs } from '../panels/MediaPanel';
import { trackHeight } from './Timeline';

const COLOR = { video: 'bg-video', image: 'bg-image', audio: 'bg-audio', text: 'bg-title' };
/** Height of the line that names a clip. It lies over pictures and above a waveform that has none. */
const LABEL = 18;
interface Drag { base: Project; x: number; y: number; mode: 'move' | 'start' | 'end'; key: string; moved: boolean; toggle: boolean; narrow: boolean; /** A finger on a clip that is not selected yet. */ tap: boolean }

/** Everything that can be done to the selected clips. */
export function clipMenu(c: Clip): MenuItem[] {
  const media = c.mediaId ? project().media[c.mediaId] : undefined;
  return [
    { label: 'Split at playhead', shortcut: 'S', onSelect: C.split }, { label: 'Join', shortcut: 'Ctrl+J', onSelect: C.join }, '-',
    { label: 'Copy', shortcut: 'Ctrl+C', onSelect: C.copy }, { label: 'Cut', shortcut: 'Ctrl+X', onSelect: C.cut }, { label: 'Duplicate', shortcut: 'Ctrl+D', onSelect: C.duplicate }, '-',
    { label: 'Group', shortcut: 'Ctrl+G', onSelect: C.group }, { label: 'Ungroup', shortcut: 'Ctrl+Shift+G', disabled: !c.groupId, onSelect: C.ungroup },
    ...(c.kind === 'video' ? [{ label: 'Detach audio', disabled: !media?.hasAudio || c.audio.muted, onSelect: C.detachAudio }, { label: 'Freeze frame', onSelect: () => void C.freezeFrame() }] : []), '-',
    { label: 'Delete', shortcut: 'Del', danger: true, onSelect: () => C.remove(false) }, { label: 'Ripple delete', shortcut: 'Shift+Del', danger: true, onSelect: () => C.remove(true) },
  ];
}

export const ClipView = memo(function ClipView({ clip: c, track, range }: { clip: Clip; track: Track; range: { from: number; to: number } }) {
  const z = useEditor((s) => s.pxPerFrame), on = useEditor((s) => s.selection.includes(c.id)), missing = useEditor((s) => !!c.mediaId && s.missing.includes(c.mediaId)), media = useProject((p) => (c.mediaId ? p.media[c.mediaId] : undefined));
  const drag = useRef<Drag | null>(null), h = trackHeight(track.kind), w = Math.max(3, c.duration * z);
  const down = (e: React.PointerEvent) => {
    if (e.button || track.locked) return;
    e.stopPropagation();
    const tap = e.pointerType === 'touch' && !on;
    if (!tap) e.currentTarget.setPointerCapture(e.pointerId);
    const sel = getEditor().selection, add = e.shiftKey || e.ctrlKey || e.metaKey, edge = (e.target as HTMLElement).dataset.edge as 'start' | 'end' | undefined;
    if (!on && !tap) select(add ? [...sel, ...expandGroups(project(), [c.id])] : expandGroups(project(), [c.id]));
    drag.current = { base: project(), x: e.clientX, y: e.clientY, mode: edge ?? 'move', key: `clip:${crypto.randomUUID()}`, moved: false, toggle: on && add, narrow: on && !add, tap };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4)) return;
    d.moved = true;
    if (d.tap) return;
    const { snapping, ripple, playhead, selection } = getEditor(), raw = Math.round((e.clientX - d.x) / z), ids = new Set(expandGroups(d.base, selection));
    const orig = findClip(d.base, c.id)!.clip, all = [...ids].flatMap((i) => findClip(d.base, i)?.clip ?? []);
    const edges = d.mode === 'move' ? all.flatMap((x) => [x.start, clipEnd(x)]) : [d.mode === 'start' ? orig.start : clipEnd(orig)];
    const delta = snapping && !e.altKey ? snapDelta(edges, raw, snapPoints(d.base, playhead, d.mode === 'move' ? ids : new Set([c.id])), 8 / z).delta : raw;
    if (d.mode !== 'move') return edit('Trim', () => trimClip(d.base, c.id, d.mode as 'start', delta, ripple), d.key);
    const over = document.elementsFromPoint(e.clientX, e.clientY).find((x) => (x as HTMLElement).dataset?.track) as HTMLElement | undefined;
    edit('Move', (p) => {
      const target = over && over.dataset.kind === track.kind ? { clipId: c.id, trackId: over.dataset.track! } : undefined;
      const next = moveClips(d.base, selection, delta, target);
      // Blocked by another clip: stay at the last position that worked, or home if back at zero.
      return next !== d.base || delta === 0 ? next : p;
    }, d.key);
  };
  const up = (e: React.PointerEvent) => { const d = drag.current; drag.current = null; finishGesture(); if (e.type === 'pointercancel') return; if (d?.tap) { if (!d.moved) select(expandGroups(project(), [c.id])); } else if (d && !d.moved && d.toggle) select(getEditor().selection.filter((i) => i !== c.id)); else if (d && !d.moved && d.narrow) select(expandGroups(project(), [c.id])); };
  const menu = (e: React.MouseEvent) => {
    if (!on) select(expandGroups(project(), [c.id]));
    openMenu(e, clipMenu(c));
  };
  return (
    <div role="button" tabIndex={0} aria-pressed={on} aria-label={`${c.kind} clip ${c.name}`} data-testid="clip" data-clip={c.id} title={c.name}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={menu} onKeyDown={(e) => { if (e.key === 'Enter') select([c.id]); }}
      className={`absolute top-px ${on ? 'touch-none' : 'touch-pan-x touch-pan-y'} overflow-hidden rounded-lg shadow-[0_2px_6px_rgb(0_0_0_/_0.4)] after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.14),inset_0_1px_0_rgb(255_255_255_/_0.25)] select-none ${missing ? 'bg-danger/40' : COLOR[c.kind]} ${on ? 'z-[1] shadow-[0_0_18px_-2px_rgb(255_196_46_/_0.45)] outline-2 outline-accent' : ''}`} style={{ left: c.start * z, width: w, height: h - 4 }}>
      {w > 24 && c.kind !== 'text' && media && !missing && <Strip clip={c} media={media} z={z} h={h - 4} range={range} />}
      {media?.hasVideo && !missing && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-7 bg-linear-to-b from-black/75 to-transparent" />}
      <span className="pointer-events-none absolute inset-x-0 top-0 truncate px-2 text-[13px] font-medium [font-stretch:92%]" style={{ lineHeight: `${c.kind === 'text' ? h - 4 : LABEL}px` }}>{missing ? 'Missing: ' : ''}{c.text ? c.text.content.split('\n')[0] : c.name}{c.speed !== 1 ? ` ${+c.speed.toFixed(2)}×` : ''}{c.reversed ? ' reversed' : ''}</span>
      {(c.transitionIn ? [['left-0', c.transitionIn.duration]] : []).concat(c.transitionOut ? [['right-0', c.transitionOut.duration]] : []).map(([side, d]) => <span key={side} className={`pointer-events-none absolute bottom-0 h-1.5 bg-white/60 ${side}`} style={{ width: Math.min(w / 2, Number(d) * z) }} />)}
      {w > 14 && (['start', 'end'] as const).map((edge) => <span key={edge} data-edge={edge} className={`absolute inset-y-0 z-[1] w-1.5 cursor-ew-resize hover:bg-accent ${on ? 'pointer-coarse:w-4 pointer-coarse:bg-accent/70' : 'pointer-coarse:pointer-events-none'} ${edge === 'start' ? 'left-0' : 'right-0'}`} />)}
    </div>
  );
});

/** Thumbnails and waveform for the visible part of a clip only. */
function Strip({ clip: c, media, z, h, range }: { clip: Clip; media: MediaAsset; z: number; h: number; range: { from: number; to: number } }) {
  const ref = useRef<HTMLCanvasElement>(null), thumbs = useThumbs(media), fps = useProject((p) => p.settings.fps);
  const from = Math.max(0, Math.floor(range.from - c.start)), to = Math.min(c.duration, Math.ceil(range.to - c.start)), w = Math.max(1, Math.min(4000, (to - from) * z));
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let live = true;
    const dpr = devicePixelRatio, span = clipSourceSpanUs(c, fps), src = (x: number) => { const k = warpAt(c.warp, (from + x / z) / c.duration); return c.sourceInUs + span * (c.reversed ? 1 - k : k); };
    cv.width = w * dpr; cv.height = h * dpr;
    const wave = media.hasAudio && !c.audio.muted, vh = media.hasVideo ? (wave ? h * 0.7 : h) : LABEL;
    void (async () => {
      const imgs = await Promise.all(thumbs.map((s) => { const i = new Image(); i.src = s; return i.decode().then(() => i); }));
      const peaks = wave ? await session().waveform(media).catch(() => null) : null;
      if (!live) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (imgs[0]) { const iw = Math.max(8, (vh * imgs[0].width) / imgs[0].height), shift = (from * z) % iw; for (let x = -shift; x < w; x += iw) { const i = media.durationUs ? Math.floor((src(Math.max(0, x + iw / 2)) / media.durationUs) * imgs.length) : 0; ctx.drawImage(imgs[Math.min(imgs.length - 1, Math.max(0, i))]!, x, 0, iw, vh); } }
      if (peaks) { ctx.fillStyle = '#ffffffb0'; const mid = vh + (h - vh) / 2, amp = (h - vh) / 2 - 1; for (let x = 0; x < w; x += 2) { const a = (src(x) / 1e6) * PEAKS_PER_SECOND, b = (src(x + 2) / 1e6) * PEAKS_PER_SECOND; let m = 0; for (let i = Math.floor(Math.min(a, b)); i <= Math.max(a, b); i++) m = Math.max(m, peaks[i] ?? 0); const y = Math.max(0.5, m * amp); ctx.fillRect(x, mid - y, 1.4, y * 2); } }
    })().catch(() => {});
    return () => { live = false; };
  }, [c.sourceInUs, c.duration, c.speed, c.warp, c.reversed, c.audio.muted, media, thumbs, z, w, h, from, fps]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute" style={{ top: 0, left: from * z, width: w, height: h }} />;
}
