import { Button } from '../../ui/controls';
import { createEffect, FILTERS, isFilter } from '@ove/effects-engine';
import { findClip } from '@ove/timeline-engine';
import { editSelected, selected } from '../../state/commands';
import { importPack, PACK } from '../../state/media';
import { SampleTile, useSampleSource } from '../../ui/Sample';
import { GRID } from './EffectsPanel';
import { toast, useEditor, useProject } from '../../state/store';

const GROUPS = [...new Set(FILTERS.map((f) => f.group))];

const isLook = (e: { type: string }) => isFilter(e.type) || e.type === 'lut';
/** A clip has one filter at a time; choosing another replaces it and keeps its strength. */
function choose(type: string | null, lutMediaId?: string) {
  if (!selected().some((c) => c.kind !== 'audio')) return toast('Select a video, image or text clip first.');
  editSelected(type ? 'Apply filter' : 'Remove filter', (c) => {
    if (c.kind === 'audio') return;
    const i = c.effects.findIndex(isLook), intensity = c.effects[i]?.intensity ?? 1;
    c.effects = c.effects.filter((e) => !isLook(e));
    if (type) c.effects.splice(i < 0 ? c.effects.length : i, 0, createEffect(type, { intensity, ...(lutMediaId ? { lutMediaId } : {}) }));
  });
}

export function FiltersPanel() {
  const current = useEditor((s) => { const c = s.history && s.selection[0] ? findClip(s.history.present, s.selection[0])?.clip : null; return c ? ((e) => e?.lutMediaId ?? e?.type ?? null)(c.effects.find(isLook)) : undefined; });
  const media = useProject((p) => p.media), luts = Object.values(media).filter((m) => m.kind === 'lut');
  const source = useSampleSource(), tile = (type: string | null, name: string) => <SampleTile key={name} kind="effect" type={type} name={name} sourceKey={source} pressed={current === type} onClick={() => choose(type)} />;
  return (
    <div className="p-3">
      <p className="mb-3 text-dim">{current === undefined ? 'Select a clip, then choose a filter.' : 'Change the strength in the Effects tab on the right.'}</p>
      <div className={`mb-5 ${GRID}`}>{tile(null, 'No filter')}</div>
      {GROUPS.map((g) => <section key={g} className="mb-4"><h3 className="mb-1.5 font-semibold">{g}</h3><div className={GRID}>{FILTERS.filter((f) => f.group === g).map((f) => tile(f.type, f.name))}</div></section>)}
      <section className="mb-4"><h3 className="mb-1.5 font-semibold">Imported</h3>
        {!!luts.length && <div className="mb-1.5 grid grid-cols-2 gap-1.5">{luts.map((m) => <button key={m.id} type="button" title={`${m.name}${m.folder.startsWith(PACK) ? `, ${m.folder}` : ''}`} aria-pressed={current === m.id} onClick={() => choose('lut', m.id)} className={`truncate rounded bg-raised px-2 py-1.5 text-left hover:bg-line ${current === m.id ? 'ring-2 ring-accent' : ''}`}>{m.name.replace(/\.cube$/i, '')}</button>)}</div>}
        <Button className="w-full" onClick={() => void importPack()}>Import asset pack folder</Button>
      </section>
    </div>
  );
}
