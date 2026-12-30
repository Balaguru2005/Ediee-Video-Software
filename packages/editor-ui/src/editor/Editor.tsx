import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { TopBar } from './TopBar';
import { LeftPanel } from './panels/LeftPanel';
import { Preview } from './Preview';
import { Inspector } from './inspector/Inspector';
import { Timeline } from './timeline/Timeline';
import { ExportDialog } from './ExportDialog';
import { IconButton } from '../ui/controls';
import { PHONE, SHORT, useMedia } from '../ui/device';
import { Resizer } from '../ui/Resizer';
import { installShortcuts } from './shortcuts';
import { importFiles } from '../state/media';
import { useEditor } from '../state/store';
import { useExports } from '../state/exports';

/** Progress of background work, for windows too narrow to show it in the top bar. */
function TaskStrip() {
  const tasks = useEditor((s) => s.tasks);
  if (!tasks.length) return null;
  return (
    <div className="grid shrink-0 gap-1 px-3 pb-1 md:hidden" data-testid="task-strip">
      {tasks.slice(0, 2).map((t) => <div key={t.id} className="flex h-9 items-center gap-3 rounded-lg bg-panel pl-3 shadow-panel"><span className="truncate">{t.label}</span><progress aria-label={t.label} className="h-1.5 min-w-0 flex-1 accent-accent" value={t.progress ?? undefined} max={1} />{t.progress !== null && <span className="text-dim tabular-nums">{Math.round(t.progress * 100)}%</span>}{t.cancel && t.progress !== null ? <IconButton icon={X} label={`Cancel ${t.label}`} onClick={t.cancel} /> : <span className="w-2" />}</div>)}
    </div>
  );
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function Editor() {
  const [left, setLeft] = useState(() => (innerWidth < 1300 ? 330 : 360)), [right, setRight] = useState(320), [bottom, setBottom] = useState(() => (innerHeight <= 500 ? 150 : Math.max(212, Math.round(innerHeight * 0.35))));
  const [side, setSide] = useState<'left' | 'right' | null>(null);
  const [dropping, setDropping] = useState(false), phone = useMedia(PHONE), short = useMedia(SHORT);
  const exportOpen = useEditor((s) => s.exportOpen);
  useEffect(() => installShortcuts(), []);
  // Turning a phone changes the height a lot, so the timeline must give way to the picture.
  useEffect(() => { const fit = () => setBottom((v) => (innerHeight <= 500 ? 150 : clamp(Math.max(v, Math.min(212, innerHeight * 0.35)), 140, Math.max(140, innerHeight - 260)))); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, []);
  useEffect(() => {
    // Leaving while an export runs would lose it, so ask first.
    const warn = (e: BeforeUnloadEvent) => { if (useExports.getState().queue.some((q) => q.status === 'running' || q.status === 'queued')) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);
  const files = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  const drawer = (which: 'left' | 'right', width: number, node: ReactNode) => (
    <div style={{ '--w': `${width}px`, ...(short ? { position: 'fixed', top: 50, bottom: 4 } : {}) } as React.CSSProperties}
      className={`min-h-0 w-[var(--w)] shrink-0 overflow-hidden rounded-xl bg-panel shadow-panel max-lg:absolute max-lg:inset-y-0 max-lg:z-30 max-lg:w-80 max-lg:max-w-[88vw] max-lg:shadow-float ${which === 'left' ? 'max-lg:left-2' : 'max-lg:right-2'} ${side === which ? '' : 'max-lg:hidden'}`}>{node}</div>
  );
  return (
    <div className="safe-area flex h-full flex-col overflow-hidden bg-[radial-gradient(90rem_30rem_at_50%_-6rem,#1d1e22,transparent)]" onDragOver={(e) => { if (files(e)) { e.preventDefault(); setDropping(true); } }} onDragLeave={(e) => { if (!e.relatedTarget) setDropping(false); }}
      onDrop={(e) => { setDropping(false); if (files(e)) { e.preventDefault(); void importFiles([...e.dataTransfer.files]); } }}>
      <TopBar onPanel={(s) => setSide(side === s ? null : s)} />
      <TaskStrip />
      <div className="relative flex min-h-0 flex-1 px-2">
        {side && !phone && <div aria-hidden className="absolute inset-0 z-20 lg:hidden" onClick={() => setSide(null)} />}
        {!phone && drawer('left', left, <LeftPanel />)}
        <Resizer axis="x" label="Resize library" onMove={(d) => setLeft((v) => clamp(v + d, 280, 640))} />
        <Preview />
        <Resizer axis="x" label="Resize properties" onMove={(d) => setRight((v) => clamp(v - d, 290, 520))} />
        {!phone && drawer('right', right, <Inspector />)}
      </div>
      <Resizer axis="y" label="Resize timeline" onMove={(d) => setBottom((v) => clamp(v - d, 140, innerHeight - 260))} />
      <div style={{ height: phone && side ? `max(${bottom}px, 50%)` : bottom }} className="relative shrink-0 px-2 pb-2 max-sm:px-1 max-sm:pb-1">
        <Timeline />
        {phone && side && (
          <section aria-label={side === 'left' ? 'Library' : 'Properties'} className="absolute inset-0 z-30 flex flex-col overflow-hidden rounded-t-2xl bg-panel shadow-float">
            <div className="flex h-10 shrink-0 items-center border-b border-line pr-1 pl-4"><h2 className="flex-1 font-semibold">{side === 'left' ? 'Library' : 'Properties'}</h2><IconButton icon={X} label="Close panel" className="size-10!" onClick={() => setSide(null)} /></div>
            <div className="min-h-0 flex-1">{side === 'left' ? <LeftPanel /> : <Inspector />}</div>
          </section>
        )}
      </div>
      {exportOpen && <ExportDialog />}
      {dropping && <div className="pointer-events-none fixed inset-2 z-40 grid place-content-center rounded-xl border-2 border-dashed border-accent bg-bg/85 text-2xl font-semibold">Drop files to import</div>}
    </div>
  );
}
