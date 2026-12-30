import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw, Trash2 } from 'lucide-react';
import type { Draft } from 'immer';
import { createEffect, defaultParams, getEffect } from '@ove/effects-engine';
import type { Clip, EffectInstance } from '@ove/shared-types';
import { editClips } from '@ove/timeline-engine';
import { edit, finishGesture, setEditor } from '../../state/store';
import { Button, Empty, IconButton, Section, Slider } from '../../ui/controls';

export function EffectsTab({ clip }: { clip: Clip }) {
  const change = (label: string, fn: (d: Draft<Clip>) => void, key: string | null = null) => edit(label, (p) => editClips(p, [clip.id], fn), key);
  const one = (e: EffectInstance, label: string, fn: (d: Draft<EffectInstance>) => void, key?: string) => change(label, (d) => { const x = d.effects.find((y) => y.id === e.id); if (x) fn(x); }, key ? `fx:${e.id}:${key}` : null);
  const move = (i: number, by: number) => change('Reorder effects', (d) => { const [x] = d.effects.splice(i, 1); d.effects.splice(i + by, 0, x!); });
  const adjust = clip.effects.find((e) => e.type === 'adjust');
  return (
    <>
      {!adjust && <div className="border-b border-line p-3"><Button className="w-full" onClick={() => change('Color correction', (d) => { d.effects.unshift(createEffect('adjust')); })}>Add color correction</Button></div>}
      {!clip.effects.length && <Empty title="No effects yet"><p className="mb-3">Effects are applied from top to bottom.</p><Button onClick={() => setEditor({ leftTab: 'effects' })}>Browse effects</Button></Empty>}
      {clip.effects.map((e, i) => {
        const def = getEffect(e.type);
        return (
          <Section key={e.id} title={def?.name ?? e.type} actions={<>
            <IconButton icon={ArrowUp} label="Move up" className="size-7!" disabled={!i} onClick={() => move(i, -1)} />
            <IconButton icon={ArrowDown} label="Move down" className="size-7!" disabled={i === clip.effects.length - 1} onClick={() => move(i, 1)} />
            <IconButton icon={RotateCcw} label="Reset effect" className="size-7!" onClick={() => def && one(e, 'Reset effect', (d) => { d.params = defaultParams(def); d.intensity = 1; })} />
            <IconButton icon={e.enabled ? Eye : EyeOff} label={e.enabled ? 'Turn off effect' : 'Turn on effect'} className="size-7!" onClick={() => one(e, 'Toggle effect', (d) => { d.enabled = !d.enabled; })} />
            <IconButton icon={Trash2} label="Remove effect" className="size-7!" onClick={() => change('Remove effect', (d) => { d.effects.splice(i, 1); })} />
          </>}>
            <Slider label="Intensity" value={e.intensity} min={0} max={1} reset={1} onChange={(v) => one(e, 'Effect intensity', (d) => { d.intensity = v; }, 'intensity')} onEnd={finishGesture} />
            {def?.params.map((p) => <Slider key={p.key} label={p.label} value={e.params[p.key] ?? p.default} min={p.min} max={p.max} step={p.step} reset={p.default} onChange={(v) => one(e, p.label, (d) => { d.params[p.key] = v; }, p.key)} onEnd={finishGesture} />)}
          </Section>
        );
      })}
      {clip.effects.length > 1 && <div className="p-3"><Button variant="ghost" className="w-full text-dim" onClick={() => change('Remove all effects', (d) => { d.effects = []; })}>Remove all effects</Button></div>}
    </>
  );
}
