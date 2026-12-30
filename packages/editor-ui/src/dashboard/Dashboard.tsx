import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Film, FolderOpen, MoreHorizontal, Plus, Search } from 'lucide-react';
import { duplicateProject, parseProject, serializeProject } from '@ove/project-engine';
import { createProject, formatTimecode, newId, type Project, type ProjectSummary, type StorageStatus } from '@ove/shared-types';
import { adapter } from '../state/session';
import { saveText } from '../state/media';
import { errorText, toast } from '../state/store';
import { Button, Dialog, Empty, IconButton } from '../ui/controls';
import { openMenu } from '../ui/Menu';
import { NewProject } from './NewProject';
import { Hero } from './Hero';

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(); };
export const bytes = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`);
type Modal = { kind: 'new' } | { kind: 'rename' | 'delete'; p: ProjectSummary } | { kind: 'restore'; p: ProjectSummary; list: { savedAt: number; data: unknown }[] } | { kind: 'clean'; files: { locator: string; size: number }[] };

export function Dashboard() {
  const go = useNavigate();
  const [items, setItems] = useState<ProjectSummary[] | null>(null);
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<Modal | null>(null);
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const refresh = useCallback(async () => { setItems(await adapter().projects.list()); setStorage(await adapter().storage.status()); }, []);
  const guard = useCallback(async (fn: () => Promise<unknown>) => { try { await fn(); await refresh(); } catch (e) { toast(errorText(e), 'error'); } }, [refresh]);
  useEffect(() => { void guard(async () => {}); }, [guard]);
  const shown = useMemo(() => items?.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase())) ?? [], [items, query]);
  const load = async (id: string) => parseProject(await adapter().projects.load(id));

  const importProject = () => guard(async () => {
    const f = await new Promise<File | null>((res) => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.ovep,.json' }); i.onchange = () => res(i.files?.[0] ?? null); i.oncancel = () => res(null); i.click(); });
    if (!f) return;
    let p: Project = parseProject(await f.text());
    if (items?.some((x) => x.id === p.id)) p = { ...p, id: newId(), name: `${p.name} (imported)`.slice(0, 200) };
    await adapter().projects.save(p, null);
    go(`/project/${p.id}`);
  });
  const findUnused = () => guard(async () => {
    const used = new Set<string>();
    for (const s of await adapter().projects.list())
      for (const raw of [await adapter().projects.load(s.id), ...(await adapter().projects.snapshots(s.id)).map((x) => x.data)])
        for (const m of Object.values((raw as Project).media)) { used.add(m.locator); if (m.proxyLocator) used.add(m.proxyLocator); }
    const files = (await adapter().media.list()).filter((f) => !used.has(f.locator));
    if (files.length) setModal({ kind: 'clean', files }); else toast('Every stored file is used by a project.');
  });
  const start = (size: string) => guard(async () => { const [width, height] = size.split('x').map(Number), p = createProject('Untitled project', { width: width!, height: height! }); await adapter().projects.save(p, null); go(`/project/${p.id}`); });
  const menu = (p: ProjectSummary) => [
    { label: 'Open', onSelect: () => go(`/project/${p.id}`) },
    { label: 'Rename', onSelect: () => setModal({ kind: 'rename', p }) },
    { label: 'Duplicate', onSelect: () => guard(async () => adapter().projects.save(duplicateProject(await load(p.id)), p.thumbnail)) },
    { label: 'Export project file', onSelect: () => guard(async () => saveText(`${p.name.replace(/[<>:"/\\|?*]+/g, '_')}.ovep`, 'application/json', serializeProject(await load(p.id)))) },
    { label: 'Restore earlier version', onSelect: () => guard(async () => { const list = await adapter().projects.snapshots(p.id); if (list.length) setModal({ kind: 'restore', p, list }); else toast('There are no earlier versions yet.'); }) },
    '-' as const,
    { label: 'Delete', danger: true, onSelect: () => setModal({ kind: 'delete', p }) },
  ];

  return (
    <div className="h-full overflow-auto">
      <main className="mx-auto max-w-[88rem] px-6 py-5 max-sm:px-3">
        <header className="mb-5 flex flex-wrap items-center gap-2">
          <h1 className="mr-auto flex items-center gap-2.5 text-lg font-bold [font-stretch:110%] max-sm:w-full"><Mark />Open Video Editor</h1>
          <Button onClick={importProject}><FolderOpen size={15} aria-hidden />Import project</Button>
          <Button variant="primary" onClick={() => setModal({ kind: 'new' })}><Plus size={15} aria-hidden />New project</Button>
        </header>
        <div className="mb-10"><Hero onStart={start} /></div>
        {!!items?.length && (
          <div className="mb-4 flex flex-wrap items-center gap-4"><h2 className="mr-auto text-xl font-semibold">Your projects</h2><label className="flex h-9 w-64 items-center gap-2 rounded-lg bg-panel px-3 shadow-sunk focus-within:outline focus-within:outline-accent"><Search size={15} className="text-dim" aria-hidden /><span className="sr-only">Search projects</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects" className="min-w-0 flex-1 bg-transparent outline-none" /></label></div>
        )}
        {items && !items.length && <div className="text-dim"><p className="text-base font-semibold text-text">No projects yet</p><p>Pick a shape above to start your first one. Projects and media stay on this device.</p></div>}
        {!!items?.length && !shown.length && <Empty title={`No projects match “${query}”`} />}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">
          {shown.map((p) => (
            <li key={p.id} className="group relative overflow-hidden rounded-xl bg-panel shadow-panel transition-colors hover:bg-raised" onContextMenu={(e) => openMenu(e, menu(p))}>
              <button type="button" className="block w-full text-left" onClick={() => go(`/project/${p.id}`)}>
                <span className="grid aspect-video place-items-center overflow-hidden bg-[#17181a]">{p.thumbnail ? <img src={p.thumbnail} alt="" className="size-full object-contain " /> : <Film className="text-line" size={32} aria-hidden />}</span>
                <span className="block p-3 pr-10"><span className="block truncate text-base font-semibold">{p.name}</span><span className="block truncate text-dim tabular-nums">{formatTimecode(p.durationSeconds * 30, { num: 30, den: 1 }).slice(0, 8)}, edited {ago(p.modifiedAt)}</span></span>
              </button>
              <IconButton icon={MoreHorizontal} label={`Options for ${p.name}`} className="absolute right-2 bottom-3" onClick={(e) => openMenu(e, menu(p))} />
            </li>
          ))}
        </ul>
        {storage && !!items?.length && (
          <footer className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-dim">
            <p>{bytes(storage.usedBytes)} used of {bytes(storage.quotaBytes)} available to this browser.</p>
            <Button variant="ghost" onClick={findUnused}>Free up space</Button>
            {!storage.persistent && <p className="flex flex-wrap items-center gap-2 text-text">Your browser may delete projects if the disk fills up. <Button onClick={() => guard(async () => { if (!(await adapter().storage.requestPersistence())) toast('The browser declined. Export project files to keep a backup.', 'error'); })}>Protect storage</Button></p>}
          </footer>
        )}
      </main>
      {modal?.kind === 'new' && <NewProject onClose={() => setModal(null)} onCreate={(p) => guard(async () => { await adapter().projects.save(p, null); go(`/project/${p.id}`); })} />}
      {modal?.kind === 'rename' && <Rename name={modal.p.name} onClose={() => setModal(null)} onSave={(name) => guard(async () => { setModal(null); await adapter().projects.save({ ...(await load(modal.p.id)), name, modifiedAt: Date.now() }); })} />}
      {modal?.kind === 'delete' && <Dialog title={`Delete “${modal.p.name}”?`} onClose={() => setModal(null)}><p className="mb-5 text-dim">The project and its earlier versions will be deleted. This cannot be undone.</p><div className="flex justify-end gap-2"><Button onClick={() => setModal(null)}>Keep project</Button><Button variant="danger" onClick={() => guard(async () => { setModal(null); await adapter().projects.remove(modal.p.id); })}>Delete project</Button></div></Dialog>}
      {modal?.kind === 'restore' && <Dialog title={`Earlier versions of “${modal.p.name}”`} onClose={() => setModal(null)}><p className="mb-3 text-dim">The version you pick opens as a copy.</p><ul className="grid gap-1">{modal.list.map((s) => <li key={s.savedAt}><Button className="w-full" onClick={() => guard(async () => { setModal(null); await adapter().projects.save(duplicateProject(parseProject(s.data), `${modal.p.name} (restored)`), modal.p.thumbnail); })}>{new Date(s.savedAt).toLocaleString()}</Button></li>)}</ul></Dialog>}
      {modal?.kind === 'clean' && <Dialog title="Free up space" onClose={() => setModal(null)}><p className="mb-5 text-dim">{modal.files.length} stored files ({bytes(modal.files.reduce((s, f) => s + f.size, 0))}) are not used by any project or earlier version. Your original files are not affected.</p><div className="flex justify-end gap-2"><Button onClick={() => setModal(null)}>Keep files</Button><Button variant="danger" onClick={() => guard(async () => { setModal(null); for (const f of modal.files) await adapter().media.remove(f.locator); })}>Delete unused files</Button></div></Dialog>}
    </div>
  );
}

function Rename({ name, onClose, onSave }: { name: string; onClose(): void; onSave(n: string): void }) {
  const [v, setV] = useState(name);
  return <Dialog title="Rename project" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSave(v.trim()); }}><label className="mb-1 block text-dim" htmlFor="rename">Name</label><input id="rename" autoFocus value={v} maxLength={200} onChange={(e) => setV(e.target.value)} className="mb-5 h-9 w-full rounded-md bg-bg px-3" /><div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={!v.trim()}>Rename</Button></div></form></Dialog>;
}

/** Two clips and the playhead, as on the app icon. */
const Mark = () => <svg aria-hidden viewBox="0 0 28 28" className="size-7"><rect x="1" y="5" width="14" height="8" rx="2.5" fill="var(--color-accent)" /><rect x="8" y="15" width="19" height="8" rx="2.5" fill="#d9534f" /><path d="M17.5 1v26" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>;
