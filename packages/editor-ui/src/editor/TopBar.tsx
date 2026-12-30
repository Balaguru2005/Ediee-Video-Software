import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, Download, Keyboard, PanelLeft, PanelRight, Redo2, Settings2, Undo2, X } from 'lucide-react';
import { produce } from 'immer';
import { edit, redoEdit, setEditor, undoEdit, useEditor, useProject } from '../state/store';
import { useExports } from '../state/exports';
import { Button, Color, Dialog, IconButton, NumberInput, Select } from '../ui/controls';
import { SHORTCUTS } from './shortcuts';
import { SIZES } from '../dashboard/NewProject';

const SAVE = { saved: 'Saved', pending: 'Unsaved changes', saving: 'Saving…', error: 'Not saved' } as const;

export function TopBar({ onPanel }: { onPanel(s: 'left' | 'right'): void }) {
  const go = useNavigate(), name = useProject((p) => p.name), save = useEditor((s) => s.save), tasks = useEditor((s) => s.tasks);
  const past = useEditor((s) => s.history!.past), future = useEditor((s) => s.history!.future);
  const running = useExports((s) => s.queue.find((q) => q.status === 'running'));
  const [draft, setDraft] = useState<string | null>(null), [modal, setModal] = useState<'keys' | 'settings' | null>(null);
  const rename = () => { const n = draft?.trim(); if (n && n !== name) edit('Rename project', (p) => ({ ...p, name: n })); setDraft(null); };
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 px-2.5 max-sm:gap-0 max-sm:px-1">
      <IconButton icon={ArrowLeft} label="All projects" onClick={() => go('/')} />
      <IconButton icon={PanelLeft} label="Library" className="lg:hidden" onClick={() => onPanel('left')} />
      <input aria-label="Project name" value={draft ?? name} maxLength={200} onChange={(e) => setDraft(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur(); } }} className="h-8 w-56 min-w-0 shrink max-sm:px-1 truncate rounded-md bg-transparent px-2 text-base font-semibold hover:bg-panel focus:bg-panel" />
      <IconButton icon={Undo2} label={past.length ? `Undo ${past.at(-1)!.label.toLowerCase()} (Ctrl+Z)` : 'Nothing to undo'} disabled={!past.length} onClick={undoEdit} />
      <IconButton icon={Redo2} label={future.length ? `Redo ${future[0]!.label.toLowerCase()} (Ctrl+Shift+Z)` : 'Nothing to redo'} disabled={!future.length} onClick={redoEdit} />
      <span role="status" data-testid="save-status" className={`ml-2 flex items-center gap-1.5 text-[13px] max-sm:hidden before:size-1.5 before:rounded-full ${save === 'error' ? 'text-danger before:bg-danger' : save === 'saved' ? 'text-dim before:bg-[#4cc38a]' : 'text-dim before:bg-dim'}`}>{SAVE[save]}</span>
      <div className="ml-auto flex min-w-0 items-center gap-3 px-2 max-md:hidden">
        {tasks.slice(0, 2).map((t) => (
          <span key={t.id} className="flex items-center gap-2 text-dim"><span className="max-w-40 truncate">{t.label}</span><progress aria-label={t.label} className="h-1.5 w-24 accent-accent" value={t.progress ?? undefined} max={1} />{t.cancel && t.progress !== null && <IconButton icon={X} label={`Cancel ${t.label}`} className="size-5" onClick={t.cancel} />}</span>
        ))}
      </div>
      <IconButton icon={Settings2} label="Project settings" onClick={() => setModal('settings')} />
      <IconButton icon={Keyboard} label="Keyboard shortcuts" className="max-sm:hidden" onClick={() => setModal('keys')} />
      <IconButton icon={PanelRight} label="Properties" className="lg:hidden" onClick={() => onPanel('right')} />
      <Button variant="primary" className="ml-1.5 h-8.5 shrink-0 px-4 max-sm:px-3" onClick={() => setEditor({ exportOpen: true })}><Download size={15} className="max-sm:hidden" aria-hidden />{running ? `Exporting ${Math.round(running.progress * 100)}%` : 'Export'}</Button>
      {modal === 'keys' && <Dialog title="Keyboard shortcuts" wide onClose={() => setModal(null)}><dl className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">{SHORTCUTS.map(([k, t]) => <div key={k} className="flex justify-between"><dt className="text-dim">{t}</dt><dd>{k.replace('Arrow', '')}</dd></div>)}</dl></Dialog>}
      {modal === 'settings' && <Settings onClose={() => setModal(null)} />}
    </header>
  );
}

function Settings({ onClose }: { onClose(): void }) {
  const s = useProject((p) => p.settings), key = `${s.width}x${s.height}`, preset = SIZES.some(([k]) => k === key) ? key : 'custom';
  const patch = (v: Partial<typeof s>) => edit('Project settings', (p) => produce(p, (d) => { Object.assign(d.settings, v); }), 'settings');
  return (
    <Dialog title="Project settings" onClose={onClose}>
      <Select label="Frame size" value={preset} options={SIZES} onChange={(v) => { if (v !== 'custom') { const [width, height] = v.split('x').map(Number); patch({ width: width!, height: height! }); } }} />
      <div className="flex items-center gap-2 py-1 pl-[6.5rem]"><NumberInput label="Width" value={s.width} min={16} max={7680} onChange={(v) => patch({ width: Math.round(v / 2) * 2 })} />×<NumberInput label="Height" value={s.height} min={16} max={7680} onChange={(v) => patch({ height: Math.round(v / 2) * 2 })} /></div>
      <Color label="Background" value={s.background} onChange={(background) => patch({ background })} onEnd={() => {}} />
      <p className="mt-3 text-dim">{+(s.fps.num / s.fps.den).toFixed(3)} frames per second. The project frame rate is fixed once created; you can choose a different rate when exporting.</p>
      <div className="mt-5 flex justify-end"><Button variant="primary" onClick={onClose}>Done</Button></div>
    </Dialog>
  );
}
