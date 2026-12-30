import type { ReactNode } from 'react';
import type { Draft } from 'immer';
import { clipEnd, clipSourceSpanUs, defaultTransform, type Clip, type Transition } from '@ove/shared-types';
import { getTransition, TRANSITIONS } from '@ove/transition-engine';
import { RAMPS, setSpeed } from '@ove/timeline-engine';
import { EASINGS } from '@ove/animation-engine';
import * as C from '../../state/commands';
import { edit, finishGesture, getEditor, useProject } from '../../state/store';
import { Button, Check, Color, Section, Select, Slider } from '../../ui/controls';
import { Animated } from './Animated';

const easingName = (e: unknown) => Object.entries(EASINGS).find(([, v]) => JSON.stringify(v) === JSON.stringify(e))?.[0] ?? 'Custom';

export function VideoTab({ clip: c }: { clip: Clip }) {
  const { width, height, fps } = useProject((p) => p.settings), t = c.transform;
  const set = (label: string, fn: (d: Draft<Clip>) => void, key?: string) => C.editSelected(label, fn, key ? `${key}:${c.id}` : null);
  const S = (label: string, value: number, min: number, max: number, reset: number, fn: (d: Draft<Clip>, v: number) => void, step?: number, after?: ReactNode) => <Slider key={label} label={label} value={value} min={min} max={max} step={step} reset={reset} onChange={(v) => set(label, (d) => fn(d, v), label)} onEnd={finishGesture} after={after} />, gap = <span className="w-6" />;
  return (
    <>
      <Section title="Transform" actions={<Button variant="ghost" className="h-7 px-2 text-dim" onClick={() => set('Reset transform', (d) => { d.transform = defaultTransform(); for (const k of ['x', 'y', 'scale', 'rotation', 'opacity'] as const) delete d.keyframes[k]; })}>Reset</Button>}>
        <Animated clip={c} prop="x" label="Position X" min={-width} max={width} step={1} reset={0} />
        <Animated clip={c} prop="y" label="Position Y" min={-height} max={height} step={1} reset={0} />
        <Animated clip={c} prop="scale" label="Scale" min={0} max={5} reset={1} />
        {S('Width', t.scaleX, 0, 3, 1, (d, v) => { d.transform.scaleX = v; }, undefined, gap)}
        {S('Height', t.scaleY, 0, 3, 1, (d, v) => { d.transform.scaleY = v; }, undefined, gap)}
        <Animated clip={c} prop="rotation" label="Rotation" min={-360} max={360} step={0.5} reset={0} />
        <Animated clip={c} prop="opacity" label="Opacity" min={0} max={1} reset={1} />
        {c.kind !== 'text' && <Select label="Fit" value={t.fit} options={[['contain', 'Fit inside'], ['cover', 'Fill frame'], ['stretch', 'Stretch']]} onChange={(v) => set('Fit', (d) => { d.transform.fit = v; })} />}
        <Select label="Blend" value={t.blend} options={[['normal', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['add', 'Add'], ['overlay', 'Overlay']]} onChange={(v) => set('Blend mode', (d) => { d.transform.blend = v; })} />
        <div className="flex gap-4"><Check label="Flip horizontally" checked={t.flipH} onChange={(v) => set('Flip', (d) => { d.transform.flipH = v; })} /><Check label="Flip vertically" checked={t.flipV} onChange={(v) => set('Flip', (d) => { d.transform.flipV = v; })} /></div>
      </Section>
      {c.kind !== 'text' && <Section title="Crop" open={false}>{(['left', 'top', 'right', 'bottom'] as const).map((k) => S(k[0]!.toUpperCase() + k.slice(1), t.crop[k], 0, 0.95, 0, (d, v) => { const o = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[k] as 'left'; d.transform.crop[k] = Math.min(v, 0.98 - d.transform.crop[o]); }))}</Section>}
      {c.kind === 'video' && (
        <Section title="Speed">
          <Slider label="Speed" value={c.speed} min={0.1} max={8} step={0.05} reset={1} onChange={(v) => edit('Speed', (p) => getEditor().selection.reduce((q, id) => setSpeed(q, id, v), p), `speed:${c.id}`)} onEnd={finishGesture} />
          <Check label="Play in reverse" checked={c.reversed} onChange={(v) => set('Reverse', (d) => { d.reversed = v; })} />
          <p className="text-dim">Uses {(clipSourceSpanUs(c, fps) / 1e6).toFixed(2)} s of the original.</p>
          <p className="mt-3 mb-1.5">Speed ramp</p>
          <div className="grid grid-cols-2 gap-1.5">{Object.keys(RAMPS).map((r) => <Button key={r} onClick={() => C.applyRamp(r)}>{r}</Button>)}</div>
          {c.warp && <Button className="mt-1.5 w-full" onClick={() => set('Remove speed ramp', (d) => { d.warp = null; })}>Remove speed ramp</Button>}
          <Button className="mt-2 w-full" onClick={C.freezeFrame}>Freeze frame at playhead</Button>
        </Section>
      )}
      {c.kind === 'video' && (
        <Section title="Stabilization" open={false}>
          {c.stabilization ? <><Check label="Stabilize" checked={c.stabilization.enabled} onChange={(v) => set('Stabilization', (d) => { if (d.stabilization) d.stabilization.enabled = v; })} /><p className="mb-2 text-dim">Zoomed in {Math.round((c.stabilization.zoom - 1) * 100)}% to hide moving edges.</p></> : <p className="mb-2 text-dim">Smooths side-to-side and up-down camera shake.</p>}
          <Button className="w-full" onClick={() => C.stabilize()}>{c.stabilization ? 'Analyze again' : 'Analyze clip'}</Button>
        </Section>
      )}
      {c.kind !== 'text' && (
        <Section title="Chroma key" open={false}>
          <Check label="Remove a color" checked={c.chroma.enabled} onChange={(v) => set('Chroma key', (d) => { d.chroma.enabled = v; })} />
          {c.chroma.enabled && <><Color label="Color" value={c.chroma.color} onChange={(v) => set('Key color', (d) => { d.chroma.color = v; }, 'key')} onEnd={finishGesture} />{S('Range', c.chroma.similarity, 0, 1, 0.3, (d, v) => { d.chroma.similarity = v; })}{S('Softness', c.chroma.smoothness, 0, 1, 0.1, (d, v) => { d.chroma.smoothness = v; })}{S('Spill removal', c.chroma.spill, 0, 1, 0.5, (d, v) => { d.chroma.spill = v; })}{S('Shrink edge', c.chroma.shrink, 0, 1, 0, (d, v) => { d.chroma.shrink = v; })}{S('Clean backdrop', c.chroma.clipLow, 0, 0.9, 0, (d, v) => { d.chroma.clipLow = v; })}{S('Fill subject', 1 - c.chroma.clipHigh, 0, 0.9, 0, (d, v) => { d.chroma.clipHigh = 1 - v; })}</>}
        </Section>
      )}
      <Section title="Mask" open={false}>
        <Select label="Shape" value={c.mask.shape} options={[['none', 'None'], ['rectangle', 'Rectangle'], ['ellipse', 'Ellipse'], ['linear', 'Straight edge']]} onChange={(v) => set('Mask', (d) => { d.mask.shape = v; })} />
        {c.mask.shape !== 'none' && <>
          {S('Center X', c.mask.x, 0, 1, 0.5, (d, v) => { d.mask.x = v; })}{S('Center Y', c.mask.y, 0, 1, 0.5, (d, v) => { d.mask.y = v; })}
          {c.mask.shape !== 'linear' && <>{S('Mask width', c.mask.width, 0, 2, 0.5, (d, v) => { d.mask.width = v; })}{S('Mask height', c.mask.height, 0, 2, 0.5, (d, v) => { d.mask.height = v; })}</>}
          {S('Angle', c.mask.rotation, -180, 180, 0, (d, v) => { d.mask.rotation = v; }, 1)}{S('Feather', c.mask.feather, 0, 1, 0.05, (d, v) => { d.mask.feather = v; })}
          <Check label="Invert" checked={c.mask.invert} onChange={(v) => set('Invert mask', (d) => { d.mask.invert = v; })} /></>}
        {c.matteMediaId && <Check label="Use AI background matte" checked={c.matteEnabled} onChange={(v) => set('Background matte', (d) => { d.matteEnabled = v; })} />}
      </Section>
      {(['transitionIn', 'transitionOut'] as const).map((k) => c[k] && <TransitionSection key={k} clip={c} which={k} />)}
    </>
  );
}

function TransitionSection({ clip: c, which }: { clip: Clip; which: 'transitionIn' | 'transitionOut' }) {
  const t = c[which]!, joined = useProject((p) => p.tracks.some((tr) => tr.clips.some((x) => clipEnd(x) === c.start && tr.clips.includes(c)))), fps = useProject((p) => p.settings.fps);
  const set = (patch: Partial<Transition>, key?: string) => C.editSelected('Transition', (d) => { if (d[which]) Object.assign(d[which]!, patch); }, key ? `${which}:${key}` : null);
  return (
    <Section title={which === 'transitionOut' ? 'Transition out' : joined ? 'Transition from previous clip' : 'Transition in'} actions={<Button variant="ghost" className="h-7 px-2 text-dim" onClick={() => C.editSelected('Remove transition', (d) => { d[which] = null; })}>Remove</Button>}>
      <Select label="Style" value={t.type} options={TRANSITIONS.filter((x) => x.type !== 'luma-mask' || t.maskMediaId).map((x) => [x.type, x.name] as const)} onChange={(type) => set({ type })} />
      <Slider label="Duration (s)" value={(t.duration * fps.den) / fps.num} min={0.07} max={4} reset={0.6} onChange={(v) => set({ duration: Math.max(2, Math.round((v * fps.num) / fps.den)) }, 'd')} onEnd={finishGesture} />
      {getTransition(t.type)?.directional && <Select label="Direction" value={t.direction} options={[['left', 'Left'], ['right', 'Right'], ['up', 'Up'], ['down', 'Down']]} onChange={(direction) => set({ direction })} />}
      <Slider label="Intensity" value={t.intensity} min={0} max={1} reset={1} onChange={(intensity) => set({ intensity }, 'i')} onEnd={finishGesture} />
      <Select label="Easing" value={easingName(t.easing)} options={Object.keys(EASINGS).filter((k) => k !== 'Hold' && k !== 'Overshoot').map((k) => [k, k] as const)} onChange={(v) => set({ easing: EASINGS[v]! })} />
    </Section>
  );
}
