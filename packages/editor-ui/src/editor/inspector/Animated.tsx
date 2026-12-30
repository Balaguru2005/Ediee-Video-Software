import { Diamond } from 'lucide-react';
import { valueAt } from '@ove/animation-engine';
import { setAnimated, toggleKeyframe } from '@ove/timeline-engine';
import type { AnimatableProperty, Clip } from '@ove/shared-types';
import { edit, finishGesture, getEditor, useEditor } from '../../state/store';
import { Slider } from '../../ui/controls';

/** Slider for a property that can hold keyframes; edits land on the current frame when animated. */
export function Animated({ clip, prop, label, min, max, step, reset }: { clip: Clip; prop: AnimatableProperty; label: string; min: number; max: number; step?: number; reset: number }) {
  const playhead = useEditor((s) => s.playhead), rel = Math.min(clip.duration - 1, Math.max(0, playhead - clip.start)), on = clip.keyframes[prop]?.some((k) => k.frame === rel) ?? false;
  return (
    <Slider label={label} value={valueAt(clip, prop, rel)} min={min} max={max} step={step} reset={reset} onEnd={finishGesture}
      onChange={(v) => edit(label, (p) => setAnimated(p, getEditor().selection, prop, v, clip.start + rel), `${prop}:${clip.id}:${rel}`)}
      after={<button type="button" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${label.toLowerCase()} keyframe`} title={`${on ? 'Remove' : 'Add'} keyframe`} onClick={() => edit('Keyframe', (p) => toggleKeyframe(p, clip.id, prop, playhead))} className={`grid size-6 place-items-center rounded hover:bg-raised ${clip.keyframes[prop] ? 'text-accent' : 'text-dim'}`}><Diamond size={11} fill={on ? 'currentColor' : 'none'} aria-hidden /></button>} />
  );
}
