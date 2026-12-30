import { useRef, useState } from 'react';
import { ANIMATION_PRESETS, applyEasing, EASINGS, MOTIONS, presetKeyframes } from '@ove/animation-engine';
import { ANIMATABLE, type AnimatableProperty, type Clip, type Easing, type Motion } from '@ove/shared-types';
import { editClips, setKeyframeEasing } from '@ove/timeline-engine';
import { editSelected } from '../../state/commands';
import { edit, finishGesture, useEditor, useProject } from '../../state/store';
import { Button, Check, Section, Select, Slider } from '../../ui/controls';

export function AnimateTab({ clip }: { clip: Clip }) {
  const settings = useProject((p) => p.settings), rel = useEditor((s) => s.playhead) - clip.start;
  const used = ANIMATABLE.filter((k) => clip.keyframes[k]?.length), [prop, setProp] = useState(used[0]);
  const active = used.includes(prop!) ? prop! : used[0], key = active && (clip.keyframes[active]!.findLast((k) => k.frame <= rel) ?? clip.keyframes[active]![0]!);
  return (
    <>
      {clip.kind !== 'audio' && !clip.adjustment && <Section title="Animation presets"><div className="grid grid-cols-2 gap-1.5">{ANIMATION_PRESETS.map((p) => <Button key={p} onClick={() => editSelected('Animation preset', (d) => { Object.assign(d.keyframes, presetKeyframes(p, d as Clip, settings)); })}>{p}</Button>)}</div></Section>}
      {clip.kind !== 'audio' && !clip.adjustment && <Section title="Loop motion">
        <Select<Motion['type']> label="Motion" value={clip.motion.type} options={MOTIONS} onChange={(type) => editSelected('Loop motion', (d) => { d.motion.type = type; })} />
        {clip.motion.type !== 'none' && <Slider label="Motion speed" value={clip.motion.speed} min={0.1} max={5} step={0.05} reset={1} onChange={(v) => editSelected('Motion speed', (d) => { d.motion.speed = v; }, `motion-speed:${clip.id}`)} onEnd={finishGesture} />}
        {clip.motion.type !== 'none' && clip.motion.type !== 'spin' && <Slider label="Motion amount" value={clip.motion.amount} min={0} max={1} reset={0.5} onChange={(v) => editSelected('Motion amount', (d) => { d.motion.amount = v; }, `motion-amount:${clip.id}`)} onEnd={finishGesture} />}
      </Section>}
      <Section title="Keyframes">
        {!active || !key ? <p className="text-dim">Press the diamond beside a property to set its first keyframe. Move the playhead and change the value to add more.</p> : <>
          <Select<AnimatableProperty> label="Property" value={active} options={used.map((k): readonly [AnimatableProperty, string] => [k, { x: 'Position X', y: 'Position Y', scale: 'Scale', rotation: 'Rotation', opacity: 'Opacity', volume: 'Volume' }[k]] as const)} onChange={(v) => setProp(v)} />
          <p className="py-1 text-dim">Easing after the keyframe at frame {key.frame}:</p>
          <Curve easing={key.easing} onChange={(e, live) => edit('Easing', (p) => setKeyframeEasing(p, clip.id, active, key.frame, e), live ? `ease:${clip.id}:${key.frame}` : null)} />
          {(active === 'x' || active === 'y') && <Check label="Curved motion path" checked={clip.transform.smoothPath} onChange={(v) => editSelected('Motion path', (d) => { d.transform.smoothPath = v; })} />}
          <Button className="mt-2 w-full" onClick={() => edit('Clear keyframes', (p) => editClips(p, [clip.id], (d) => { delete d.keyframes[active]; }))}>Clear these keyframes</Button>
        </>}
      </Section>
    </>
  );
}

/** Bezier editor; the graph shows progress 0-1 with room for overshoot. */
function Curve({ easing, onChange }: { easing: Easing; onChange(e: Easing, live: boolean): void }) {
  const svg = useRef<SVGSVGElement>(null), drag = useRef<0 | 1 | null>(null), b = typeof easing === 'object' ? easing.bezier : null;
  const name = Object.entries(EASINGS).find(([, v]) => JSON.stringify(v) === JSON.stringify(easing))?.[0] ?? 'Custom', Y = (v: number) => 125 - v * 100;
  const put = (i: 0 | 1, x: number, y: number) => { const n = [...b!] as [number, number, number, number]; n[i * 2] = Math.min(1, Math.max(0, x)); n[i * 2 + 1] = Math.min(1.25, Math.max(-0.25, y)); onChange({ bezier: n }, true); };
  return (
    <>
      <Select label="Curve" value={name} options={[...Object.keys(EASINGS).map((k) => [k, k] as const), ...(name === 'Custom' ? [['Custom', 'Custom'] as const] : [])]} onChange={(v) => { if (EASINGS[v]) onChange(EASINGS[v]!, false); }} />
      <svg ref={svg} viewBox="-6 0 112 150" className="my-2 h-40 w-full touch-none rounded bg-bg" onPointerMove={(e) => { if (drag.current === null) return; const m = svg.current!.getScreenCTM()!.inverse(), q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); put(drag.current, q.x / 100, (125 - q.y) / 100); }} onPointerUp={() => { drag.current = null; finishGesture(); }}>
        <path d={`M0 ${Y(0)}H100M0 ${Y(1)}H100`} stroke="var(--color-line)" />
        <polyline fill="none" stroke="var(--color-accent)" strokeWidth={1.5} points={Array.from({ length: 51 }, (_, i) => `${i * 2},${Y(applyEasing(easing, i / 50))}`).join(' ')} />
        {b && ([0, 1] as const).map((i) => { const x = b[i * 2]!, y = b[i * 2 + 1]!; return <g key={i}><line x1={i * 100} y1={Y(i)} x2={x * 100} y2={Y(y)} stroke="#9aa0a6" strokeWidth={0.7} /><circle role="slider" tabIndex={0} aria-label={`Curve handle ${i + 1}`} aria-valuenow={+x.toFixed(2)} aria-valuetext={`${x.toFixed(2)}, ${y.toFixed(2)}`} cx={x * 100} cy={Y(y)} r={4} fill="#e6e7e8" onPointerDown={(e) => { svg.current!.setPointerCapture(e.pointerId); drag.current = i; }} onKeyDown={(e) => { const d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); put(i, x + d[0]!, y + d[1]!); } }} /></g>; })}
      </svg>
    </>
  );
}
