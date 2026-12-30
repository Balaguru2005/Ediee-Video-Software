import { useState } from 'react';
import { edit, useEditor, useProject } from '../../state/store';
import { Shape, SHAPES } from '../../ui/Shapes';
import { produce } from 'immer';
import { AnimateTab } from './AnimateTab';
import { AudioTab } from './AudioTab';
import { EffectsTab } from './EffectsTab';
import { TextSection } from './TextSection';
import { VideoTab } from './VideoTab';

export function Inspector() {
  const sel = useEditor((s) => s.selection), clip = useProject((p) => { for (const t of p.tracks) for (const c of t.clips) if (c.id === sel[0]) return c; return null; });
  const media = useProject((p) => (clip?.mediaId ? p.media[clip.mediaId] : undefined));
  const [want, setTab] = useState('clip');
  if (!clip) return <ProjectShape />;
  const tabs = [...(clip.kind !== 'audio' && !clip.adjustment ? [['clip', clip.kind === 'text' ? 'Text' : 'Video']] : []), ...(clip.kind !== 'audio' ? [['effects', 'Effects']] : []), ...(media?.hasAudio ? [['audio', 'Audio']] : []), ['animate', 'Animate']];
  const tab = tabs.some(([t]) => t === want) ? want : tabs[0]![0]!;
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 px-3.5 pt-1"><h2 className="truncate text-base font-semibold">{sel.length > 1 ? `${sel.length} clips` : clip.name}</h2></div>
      <div role="tablist" aria-label="Properties" className="flex shrink-0 border-b border-line px-1.5">{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id!)} className={`-mb-px h-9 border-b-2 px-2.5 -outline-offset-2 ${tab === id ? 'border-accent font-semibold' : 'border-transparent text-dim hover:text-text'}`}>{label}</button>)}</div>
      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto" key={clip.id}>
        {tab === 'clip' && <>{clip.text && <TextSection clip={clip} />}<VideoTab clip={clip} /></>}
        {tab === 'effects' && <EffectsTab clip={clip} />}
        {tab === 'audio' && <AudioTab clip={clip} />}
        {tab === 'animate' && <AnimateTab clip={clip} />}
      </div>
    </div>
  );
}

/** With no clip selected there is still one thing worth changing here: the shape of the whole video. */
function ProjectShape() {
  const { width, height } = useProject((p) => p.settings), now = `${width}x${height}`;
  return (
    <>
      <section className="px-4 py-4"><h2 className="mb-3 text-base font-semibold">Video shape</h2>
        <ul className="grid grid-cols-3 gap-2">{SHAPES.map(([size, name, ratio, use]) => (
          <li key={size}><button type="button" aria-pressed={now === size} onClick={() => { const [w, h] = size.split('x').map(Number); edit('Video shape', (p) => produce(p, (d) => { d.settings.width = w!; d.settings.height = h!; })); }} title={use} className={`grid w-full justify-items-center gap-1.5 rounded-lg px-1 pt-3 pb-2 transition-colors ${now === size ? 'bg-raised shadow-raised' : 'bg-bg/50 hover:bg-raised/70'}`}>
            <span className="grid h-9 place-items-center"><Shape size={size} height={34} className={now === size ? 'border-accent' : 'border-dim'} /></span><span className="text-center leading-tight"><span className="block font-medium">{name} </span><span className="block text-[13px] text-dim tabular-nums">{ratio}</span></span></button></li>
        ))}</ul>
      </section>
      <p className="border-t border-line px-4 py-4 text-dim">Select a clip on the timeline to change how it looks, sounds or moves.</p>
    </>
  );
}
