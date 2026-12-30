import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Flag, Magnet, MoreHorizontal, MoveHorizontal, Plus, Scissors, Trash2, UnfoldHorizontal, ZoomIn, ZoomOut } from 'lucide-react';
import { projectDuration } from '@ove/shared-types';
import { useShallow } from 'zustand/react/shallow';
import { addTrack } from '@ove/timeline-engine';
import * as C from '../../state/commands';
import { edit, getEditor, select, setEditor, useEditor, useProject } from '../../state/store';
import { Button, IconButton } from '../../ui/controls';
import { openMenu } from '../../ui/Menu';
import { clipMenu } from './ClipView';
import { KeyframeLanes } from './KeyframeLanes';
import { Ruler } from './Ruler';
import { TrackHeader, TrackRow } from './Track';

/** On a phone the track buttons move into the track's menu, leaving the width to the clips. */
export const NARROW = Math.min(innerWidth, innerHeight) < 640 && matchMedia('(pointer: coarse)').matches || innerWidth < 640;
export const HEADER = NARROW ? 104 : 224;
export const trackHeight = (kind: string) => (kind === 'text' ? 34 : kind === 'audio' ? 50 : 68);
const MIN = 0.02, MAX = 40;

export function Timeline() {
  const scroller = useRef<HTMLDivElement>(null), [view, setView] = useState({ left: 0, width: 1000 });
  const { pxPerFrame: z, snapping, ripple, selection } = useEditor(useShallow((s) => ({ pxPerFrame: s.pxPerFrame, snapping: s.snapping, ripple: s.ripple, selection: s.selection })));
  const tracks = useProject((p) => p.tracks), total = projectDuration(tracks), rows = useMemo(() => [...tracks.filter((t) => t.kind !== 'audio').reverse(), ...tracks.filter((t) => t.kind === 'audio')], [tracks]);
  const width = Math.max(view.width - HEADER, (total + 300) * z);
  const measure = () => { const s = scroller.current; if (s) setView((v) => (v.left === s.scrollLeft && v.width === s.clientWidth ? v : { left: s.scrollLeft, width: s.clientWidth })); };
  /** Zooms about a point so whatever is under it stays put. */
  const zoom = (k: number, anchor?: number) => {
    const s = scroller.current!, old = getEditor().pxPerFrame, next = Math.min(MAX, Math.max(MIN, old * k)), at = anchor ?? Math.min(s.clientWidth - HEADER, Math.max(0, getEditor().playhead * old - s.scrollLeft));
    const frame = (s.scrollLeft + at) / old;
    setEditor({ pxPerFrame: next });
    requestAnimationFrame(() => { s.scrollLeft = frame * next - at; });
  };
  useEffect(() => {
    const s = scroller.current!, o = new ResizeObserver(measure);
    o.observe(s);
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.002), e.clientX - s.getBoundingClientRect().left - HEADER); } else if (e.shiftKey && !e.deltaX) { e.preventDefault(); s.scrollLeft += e.deltaY; } };
    s.addEventListener('wheel', wheel, { passive: false });
    return () => { o.disconnect(); s.removeEventListener('wheel', wheel); };
  }, []);
  // The same object while nothing scrolls, so tracks and clips are not drawn again on every frame.
  const range = useMemo(() => ({ from: view.left / z - 50 / z, to: (view.left + view.width) / z }), [view, z]);
  const add = (kind: 'video' | 'audio' | 'text') => edit('Add track', (p) => addTrack(p, kind).project);
  return (
    <section aria-label="Timeline" className="flex h-full flex-col overflow-hidden rounded-xl bg-panel shadow-panel">
      <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-black/40 px-2 max-sm:gap-0 max-sm:px-1">
        <Button variant="ghost" className="px-2.5" title="Split at playhead (S)" aria-label="Split at playhead (S)" disabled={!total} onClick={C.split}><Scissors size={17} aria-hidden /><span className="max-sm:hidden">Split</span></Button>
        <IconButton icon={Trash2} label="Delete (Delete)" disabled={!selection.length} onClick={() => C.remove()} />
        <IconButton icon={Copy} label="Duplicate (Ctrl+D)" disabled={!selection.length} onClick={C.duplicate} />
        <IconButton icon={Flag} label="Add marker (M)" className="max-sm:hidden" onClick={C.addMarker} />
        <IconButton icon={MoreHorizontal} label="Clip actions" className="lg:hidden" disabled={!selection.length} onClick={(e) => { const c = tracks.flatMap((t) => t.clips).find((x) => x.id === getEditor().selection[0]); if (c) openMenu(e, clipMenu(c)); }} />
        <span className="mx-1.5 h-5 w-px bg-line max-sm:mx-0.5" />
        <IconButton icon={Magnet} label="Snapping (N)" active={snapping} onClick={() => setEditor({ snapping: !snapping })} />
        <IconButton icon={MoveHorizontal} label="Ripple editing: trims and deletes close gaps" active={ripple} onClick={() => setEditor({ ripple: !ripple })} />
        <IconButton icon={Plus} label="Add track" className="ml-auto" onClick={(e) => openMenu(e, [{ label: 'Video track', onSelect: () => add('video') }, { label: 'Text track', onSelect: () => add('text') }, { label: 'Audio track', onSelect: () => add('audio') }])} />
        <IconButton icon={ZoomOut} label="Zoom out" onClick={() => zoom(1 / 1.4)} />
        <input type="range" aria-label="Timeline zoom" className="w-24 max-md:hidden" min={Math.log(MIN)} max={Math.log(MAX)} step={0.01} value={Math.log(z)} style={{ '--from': '0%', '--to': `${((Math.log(z) - Math.log(MIN)) / (Math.log(MAX) - Math.log(MIN))) * 100}%` } as React.CSSProperties} onChange={(e) => zoom(Math.exp(+e.target.value) / getEditor().pxPerFrame)} />
        <IconButton icon={ZoomIn} label="Zoom in" onClick={() => zoom(1.4)} />
        <IconButton icon={UnfoldHorizontal} label="Fit timeline to window" disabled={!total} onClick={() => { setEditor({ pxPerFrame: Math.min(MAX, Math.max(MIN, (view.width - HEADER - 40) / total)) }); scroller.current!.scrollLeft = 0; }} />
      </div>
      <div ref={scroller} data-testid="timeline-scroll" className="relative min-h-0 flex-1 overflow-auto" onScroll={measure} onPointerDown={(e) => { if (e.target === e.currentTarget) select([]); }}>
        <div className="relative" style={{ width: width + HEADER }}>
          <div className="sticky top-0 z-20 flex h-7 bg-panel"><div className="sticky left-0 z-10 shrink-0 border-r border-line bg-panel" style={{ width: HEADER }} /><Ruler width={width} range={range} /></div>
          {!total && <p className="pointer-events-none absolute z-[5] text-dim" style={{ left: view.left + HEADER + 24, top: 28 + 34 + 24 }}>{NARROW ? 'Add media from the library.' : 'Drop media here, or double-click it in the library.'}</p>}
          {rows.map((t) => <div key={t.id} className="flex border-b-2 border-panel" style={{ height: trackHeight(t.kind) }}><TrackHeader track={t} /><TrackRow track={t} width={width} range={range} /></div>)}
          <Playhead z={z} scroller={scroller} view={view} />
        </div>
      </div>
      <KeyframeLanes scrollLeft={view.left} />
    </section>
  );
}

/** The moving line, apart from the timeline so that playing redraws only this. It also keeps itself in view. */
function Playhead({ z, scroller, view }: { z: number; scroller: React.RefObject<HTMLDivElement | null>; view: { left: number; width: number } }) {
  const playhead = useEditor((s) => s.playhead), playing = useEditor((s) => s.playing);
  // The last known position is enough here: asking the page itself on every frame would make it lay everything out again.
  const known = useRef(view);
  known.current = view;
  useEffect(() => {
    const x = playhead * z, { left: a, width } = known.current, w = width - HEADER;
    if (x < a || x > a + w - 20) scroller.current!.scrollLeft = playing ? x - 40 : x - w / 2;
  }, [playhead, playing, z, scroller]);
  return <div aria-hidden data-testid="playhead" className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-text shadow-[0_0_8px_rgb(255_255_255_/_0.35)]" style={{ left: HEADER, transform: `translateX(${playhead * z}px)` }} />;
}
