import { useState } from 'react';
import { createEffect, EFFECTS } from '@ove/effects-engine';
import { TRANSITION_CATEGORIES, TRANSITIONS } from '@ove/transition-engine';
import { clipEnd, defaultTransition } from '@ove/shared-types';
import { findClip } from '@ove/timeline-engine';
import { addEffectLayer, editSelected, importLut, selected } from '../../state/commands';
import { getEditor, project, toast, useEditor } from '../../state/store';
import { pickMedia } from '../../state/media';
import { Button, FIELD, Select } from '../../ui/controls';
import { SampleTile, useSampleSource } from '../../ui/Sample';
import { Presets } from './Presets';

export const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-x-2 gap-y-2.5';
const CATEGORIES = [...new Set(EFFECTS.map((e) => e.category))].filter((c) => c !== 'Filter');
const visual = () => { const ok = selected().some((c) => c.kind !== 'audio'); if (!ok) toast('Select a video, image or text clip first.'); return ok; };
const Hint = ({ children }: { children: string }) => { const none = useEditor((s) => !s.selection.length); return none ? <p className="mb-3 text-dim">{children}</p> : null; };

export function EffectsPanel() {
  const [q, setQ] = useState(''), [only, setOnly] = useState('all'), source = useSampleSource();
  const add = async (type: string) => {
    if (!visual()) return;
    const lut = type === 'lut' ? await importLut() : undefined;
    if (type === 'lut' && !lut) return;
    editSelected('Add effect', (c) => { if (c.kind !== 'audio' && !(type === 'adjust' && c.effects.some((e) => e.type === 'adjust'))) c.effects.push(createEffect(type, lut ? { lutMediaId: lut.id } : {})); });
  };
  const list = EFFECTS.filter((e) => e.category !== 'Filter' && (only === 'all' || e.category === only) && e.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="p-3">
      <div className="mb-3 grid grid-cols-2 gap-2"><input aria-label="Search effects" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className={FIELD} /><Select hideLabel label="Effect type" value={only} onChange={setOnly} options={[['all', 'All types'], ...CATEGORIES.map((c) => [c, c] as const)]} /></div>
      <Hint>Select a clip, then choose effects to stack on it.</Hint>
      {[...new Set(list.map((e) => e.category))].map((cat) => <section key={cat} className="mb-5"><h3 className="mb-2 font-semibold">{cat}</h3>{cat === 'Body' && <p className="mb-2 text-dim">For cut-out people, stickers and text.</p>}<div className={GRID}>{list.filter((e) => e.category === cat).map((e) => (e.type === 'lut' ? <Button key={e.type} className="h-auto! min-h-16 whitespace-normal!" onClick={() => void add(e.type)}>Import LUT (.cube)</Button> : <SampleTile key={e.type} kind="effect" type={e.type} name={e.name} sourceKey={source} onClick={() => void add(e.type)} />))}</div></section>)}
      {!list.length && <p className="py-4 text-dim">No effects match. Try another word or show all types.</p>}
      <Presets />
      <Button className="mb-1.5 w-full" onClick={addEffectLayer}>Add effect layer</Button>
      <p className="text-dim">Effects and filters on this layer change every clip below it.</p>
    </div>
  );
}

export function TransitionsPanel() {
  const [q, setQ] = useState(''), [only, setOnly] = useState('all'), source = useSampleSource();
  const list = TRANSITIONS.filter((t) => (only === 'all' || t.category === only) && t.name.toLowerCase().includes(q.trim().toLowerCase()));
  const add = async (type: string) => {
    if (!visual()) return;
    const mask = type === 'luma-mask' ? (await pickMedia(['.png', '.jpg', '.jpeg', '.webp'], false))?.[0] : undefined;
    if (type === 'luma-mask' && !mask) return;
    const p = project(), fps = p.settings.fps, t = { ...defaultTransition(type, Math.max(2, Math.round((fps.num / fps.den) * 0.6))), maskMediaId: mask?.id ?? null };
    editSelected('Add transition', (c) => { if (c.kind !== 'audio') c.transitionIn = t; });
    const [c] = selected(), f = c && findClip(p, c.id), prev = f?.track.clips[f.index - 1];
    if (getEditor().selection.length === 1 && c && !(prev && clipEnd(prev) === c.start)) toast('No clip touches the start of this one, so it will appear from nothing.');
  };
  return (
    <div className="p-3">
      <div className="mb-3 grid grid-cols-2 gap-2"><input aria-label="Search transitions" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className={FIELD} /><Select hideLabel label="Transition type" value={only} onChange={setOnly} options={[['all', 'All types'], ...TRANSITION_CATEGORIES.map((c) => [c, c] as const)]} /></div>
      <Hint>Select a clip. The transition joins it with the clip before it.</Hint>
      {TRANSITION_CATEGORIES.filter((c) => list.some((t) => t.category === c)).map((cat) => <section key={cat} className="mb-5"><h3 className="mb-2 font-semibold">{cat}</h3><div className={GRID}>{list.filter((t) => t.category === cat).map((t) => <SampleTile key={t.type} kind="transition" type={t.type} name={t.name} sourceKey={source} onClick={() => void add(t.type)} />)}</div></section>)}
      {!list.length && <p className="py-4 text-dim">No transitions match. Try another word or show all types.</p>}
      <div className="grid gap-1.5">
        <Button onClick={() => { if (visual()) editSelected('Fade out', (c) => { if (c.kind !== 'audio') c.transitionOut = defaultTransition('dissolve', 18); }); }}>Fade out at the end</Button>
        <Button onClick={() => { if (visual()) editSelected('Remove transitions', (c) => { c.transitionIn = null; c.transitionOut = null; }); }}>Remove transitions</Button>
      </div>
    </div>
  );
}
