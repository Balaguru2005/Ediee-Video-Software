import { useRef } from 'react';
import { buildFrameGraph, textBounds, type LayerNode } from '@ove/render-engine';
import { valueAt } from '@ove/animation-engine';
import { setAnimated } from '@ove/timeline-engine';
import type { Project } from '@ove/shared-types';
import { edit, finishGesture, project, select, useEditor } from '../state/store';
import { isTouch } from '../ui/device';

/** Selection box, move/scale/rotate handles and the motion path, drawn over the preview. */
export function TransformOverlay({ scale }: { scale: number }) {
  const playing = useEditor((s) => s.playing);
  // Nothing is worked out while playing, which leaves that time to the picture.
  return playing || !(scale > 0) ? null : <Handles scale={scale} />;
}
function Handles({ scale }: { scale: number }) {
  const p = useEditor((s) => s.history!.present), playhead = useEditor((s) => s.playhead), selection = useEditor((s) => s.selection);
  const svg = useRef<SVGSVGElement>(null), drag = useRef<{ base: Project; n: LayerNode; x: number; y: number; mode: 'move' | 'scale' | 'rotate'; key: string } | null>(null);
  const { width: W, height: H } = p.settings;
  const layers = buildFrameGraph(p, playhead).flatMap((g) => (g.kind === 'clip' ? [g.layer] : [g.from, g.to].filter((x): x is LayerNode => !!x)))
    .filter((l) => !l.clip.adjustment)
    // Text is drawn on a full-size canvas; the box should hug the words.
    .map((l) => { if (!l.clip.text) return l; const b = textBounds(l.clip.text, W); return { ...l, width: (b.width * l.width) / W, height: (b.height * l.height) / H }; });
  const n = layers.find((l) => selection.includes(l.clip.id));
  const pt = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale - W / 2, y: (e.clientY - r.top) / scale - H / 2 }; };
  const inside = (l: LayerNode, q: { x: number; y: number }) => { const a = (-l.rotation * Math.PI) / 180, x = q.x - l.x, y = q.y - l.y; return Math.abs(x * Math.cos(a) - y * Math.sin(a)) <= l.width / 2 && Math.abs(x * Math.sin(a) + y * Math.cos(a)) <= l.height / 2; };
  const begin = (e: React.PointerEvent, mode: 'move' | 'scale' | 'rotate') => {
    if (e.button) return;
    const q = pt(e), hit = mode === 'move' ? (n && inside(n, q) ? n : layers.findLast((l) => inside(l, q))) : n;
    if (!hit) return select([]);
    e.stopPropagation();
    svg.current!.setPointerCapture(e.pointerId);
    if (!selection.includes(hit.clip.id)) select([hit.clip.id]);
    drag.current = { base: project(), n: hit, ...q, mode, key: `overlay:${crypto.randomUUID()}` };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const q = pt(e), id = d.n.clip.id, rel = playhead - d.n.clip.start, set = (b: Project, prop: 'x' | 'y' | 'scale' | 'rotation', v: number) => setAnimated(b, [id], prop, v, playhead);
    edit(d.mode === 'move' ? 'Move' : d.mode === 'scale' ? 'Scale' : 'Rotate', () => {
      if (d.mode === 'move') {
        let x = valueAt(d.n.clip, 'x', rel) + q.x - d.x, y = valueAt(d.n.clip, 'y', rel) + q.y - d.y;
        if (Math.abs(x) < 8 / scale) x = 0;
        if (Math.abs(y) < 8 / scale) y = 0;
        return set(set(d.base, 'x', Math.round(x)), 'y', Math.round(y));
      }
      if (d.mode === 'scale') return set(d.base, 'scale', Math.min(100, valueAt(d.n.clip, 'scale', rel) * (Math.hypot(q.x - d.n.x, q.y - d.n.y) / Math.max(1, Math.hypot(d.x - d.n.x, d.y - d.n.y)))));
      const a = valueAt(d.n.clip, 'rotation', rel) + ((Math.atan2(q.y - d.n.y, q.x - d.n.x) - Math.atan2(d.y - d.n.y, d.x - d.n.x)) * 180) / Math.PI;
      return set(d.base, 'rotation', e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a * 10) / 10);
    }, d.key);
  };
  const end = () => { if (drag.current) { drag.current = null; finishGesture(); } };
  const u = 1 / scale, grip = isTouch() ? 26 : 0, keys = n && (n.clip.keyframes.x ?? n.clip.keyframes.y) ? [...new Set([...(n.clip.keyframes.x ?? []), ...(n.clip.keyframes.y ?? [])].map((k) => k.frame))].sort((a, b) => a - b) : [];
  const at = (f: number) => `${valueAt(n!.clip, 'x', f)},${valueAt(n!.clip, 'y', f)}`;
  // The rotation handle sits above the box, below it near the top edge, or inside when the box fills the picture.
  const half = n ? n.height / 2 : 0, out = half + 22 * u, spin = !n ? 0 : n.y - out > -H / 2 ? -out : n.y + out < H / 2 ? out : -half + 22 * u;
  const path = keys.length > 1 ? Array.from({ length: 61 }, (_, i) => at(keys[0]! + ((keys.at(-1)! - keys[0]!) * i) / 60)).join(' ') : '';
  return (
    <svg ref={svg} aria-hidden viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} className="absolute inset-0 size-full touch-none overflow-visible" onPointerDown={(e) => begin(e, 'move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <rect x={-W / 2} y={-H / 2} width={W} height={H} fill="transparent" />
      {path && <g pointerEvents="none"><polyline points={path} fill="none" stroke="var(--color-accent)" strokeWidth={1.5 * u} strokeDasharray={`${5 * u}`} />{keys.map((k) => { const [x, y] = at(k).split(','); return <circle key={k} cx={x} cy={y} r={3.5 * u} fill="var(--color-accent)" />; })}</g>}
      {n && (
        <g transform={`translate(${n.x} ${n.y}) rotate(${n.rotation})`}>
          <rect x={-n.width / 2} y={-n.height / 2} width={n.width} height={n.height} fill="none" stroke="var(--color-accent)" strokeWidth={1.5 * u} pointerEvents="none" />
          {([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => <rect key={`${a}${b}`} x={(a * n.width) / 2 - 5 * u} y={(b * n.height) / 2 - 5 * u} width={10 * u} height={10 * u} fill="var(--color-accent)" stroke="transparent" strokeWidth={grip * u} style={{ cursor: a * b > 0 ? 'nwse-resize' : 'nesw-resize' }} onPointerDown={(e) => begin(e, 'scale')} />)}
          <circle cx={0} cy={spin} r={(5 + grip / 2) * u} fill="transparent" onPointerDown={(e) => begin(e, 'rotate')} />
          <circle cx={0} cy={spin} r={5 * u} fill="var(--color-bg)" stroke="var(--color-accent)" strokeWidth={2 * u} style={{ cursor: 'grab' }} onPointerDown={(e) => begin(e, 'rotate')} />
        </g>
      )}
    </svg>
  );
}
