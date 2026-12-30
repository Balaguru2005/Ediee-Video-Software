import { useEffect, useState } from 'react';
import { createPreset, instantiatePreset, parsePreset, type EffectPreset } from '@ove/effects-engine';
import { adapter } from '../../state/session';
import { editSelected, selected } from '../../state/commands';
import { saveText } from '../../state/media';
import { errorText, toast, useEditor, useProject } from '../../state/store';
import { Button } from '../../ui/controls';
import { openMenu } from '../../ui/Menu';

/** Saved looks. LUT files belong to a project, so effects that use one are left out. */
export function Presets() {
  const [list, setList] = useState<EffectPreset[]>([]), [name, setName] = useState<string | null>(null);
  useEditor((s) => s.selection); useProject((p) => p.tracks);
  useEffect(() => { void adapter().settings.get<EffectPreset[]>('presets').then((p) => setList(p ?? [])); }, []);
  const store = (l: EffectPreset[]) => { setList(l); void adapter().settings.set('presets', l).catch((e) => toast(errorText(e), 'error')); };
  const effects = (selected()[0]?.effects ?? []).filter((e) => !e.lutMediaId);
  const load = async () => {
    const f = await new Promise<File | null>((res) => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' }); i.onchange = () => res(i.files?.[0] ?? null); i.oncancel = () => res(null); i.click(); });
    if (f) try { store([...list, parsePreset(await f.text())]); } catch { toast('This is not a valid preset file.', 'error'); }
  };
  return (
    <section className="mb-4">
      <h3 className="mb-1.5 font-semibold">My presets</h3>
      {!!list.length && <div className="mb-1.5 grid grid-cols-2 gap-1.5">{list.map((p) => <button key={p.id} type="button" className="min-h-9 truncate rounded-md bg-raised px-2 text-left hover:bg-line" title={`${p.name}. Right-click for options.`}
        onClick={() => (selected().length ? editSelected('Apply preset', (c) => { if (c.kind !== 'audio') c.effects.push(...instantiatePreset(p)); }) : toast('Select a clip first.'))}
        onContextMenu={(e) => openMenu(e, [{ label: 'Save as file', onSelect: () => void saveText(`${p.name}.json`, 'application/json', JSON.stringify(p, null, 2)) }, { label: 'Delete preset', danger: true, onSelect: () => store(list.filter((x) => x.id !== p.id)) }])}>{p.name}</button>)}</div>}
      {name === null ? <div className="grid grid-cols-2 gap-1.5"><Button disabled={!effects.length} title={effects.length ? undefined : 'Select a clip that has effects'} onClick={() => setName('My look')}>Save look</Button><Button onClick={load}>Load file</Button></div>
        : <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) store([...list, createPreset(name.trim(), effects)]); setName(null); }}><input autoFocus aria-label="Preset name" value={name} maxLength={100} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md bg-bg px-2.5" /><Button type="submit" variant="primary">Save</Button></form>}
    </section>
  );
}
