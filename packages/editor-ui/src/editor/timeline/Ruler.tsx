import { formatTimecode, fpsValue } from '@ove/shared-types';
import { removeMarker } from '@ove/timeline-engine';
import { session } from '../../state/session';
import { edit, useEditor, useProject } from '../../state/store';
import { openMenu } from '../../ui/Menu';

export function Ruler({ width, range }: { width: number; range: { from: number; to: number } }) {
  const z = useEditor((s) => s.pxPerFrame), fps = useProject((p) => p.settings.fps), markers = useProject((p) => p.markers), base = Math.round(fpsValue(fps));
  const step = [1, 2, 5, 10, base, base * 2, base * 5, base * 10, base * 30, base * 60, base * 300, base * 600, base * 3600].find((s) => s * z >= 84) ?? base * 7200;
  const ticks: number[] = [];
  for (let f = Math.max(0, Math.floor(range.from / step) * step); f <= range.to; f += step) ticks.push(f);
  const seek = (e: React.PointerEvent) => session().seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / z);
  return (
    <div data-testid="ruler" className="relative cursor-pointer touch-none select-none" style={{ width, backgroundImage: 'linear-gradient(to right, var(--color-line) 1px, transparent 1px)', backgroundSize: `${(step * z) / 5}px 6px`, backgroundRepeat: 'repeat-x', backgroundPosition: '0 100%' }} onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); seek(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e); }}>
      {ticks.map((f) => <span key={f} className="absolute top-0 h-full border-l border-dim/60 pl-1.5 text-xs leading-5 text-dim [font-stretch:88%] tabular-nums" style={{ left: f * z }}>{step < base ? formatTimecode(f, fps).slice(3) : formatTimecode(f, fps).slice(0, 8)}</span>)}
      {markers.filter((m) => m.frame >= range.from && m.frame <= range.to).map((m) => <button key={m.id} type="button" title={`${m.label || 'Marker'}. Right-click to delete.`} aria-label={m.label || `Marker at ${formatTimecode(m.frame, fps)}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => session().seek(m.frame)} onContextMenu={(e) => openMenu(e, [{ label: 'Delete marker', danger: true, onSelect: () => edit('Delete marker', (p) => removeMarker(p, m.id)) }, { label: 'Delete all markers', danger: true, onSelect: () => edit('Delete markers', (p) => ({ ...p, markers: [] })) }])} className="absolute bottom-0 h-3 w-2.5 -translate-x-1/2 rounded-t-sm" style={{ left: m.frame * z, background: m.color }} />)}
      <Handle z={z} />
    </div>
  );
}

/** The part of the playhead you can see and aim for. The ruler under it does the dragging. */
function Handle({ z }: { z: number }) {
  const playhead = useEditor((s) => s.playhead);
  return <span aria-hidden className="pointer-events-none absolute top-0 -ml-[7px] h-7 w-3.5" style={{ transform: `translateX(${playhead * z}px)` }}><svg viewBox="0 0 14 28" className="size-full"><path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h9A1.5 1.5 0 0 1 13 2.5V14l-5 6v8H6v-8l-5-6Z" fill="var(--color-text)" /></svg></span>;
}
