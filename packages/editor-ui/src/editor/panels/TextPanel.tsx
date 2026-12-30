import { memo, useState } from 'react';
import { Captions, Download, Import } from 'lucide-react';
import { clipEnd, formatTimecode, type Clip, type TextStyle } from '@ove/shared-types';
import { editClips } from '@ove/timeline-engine';
import { TEMPLATE_GROUPS, TEMPLATES } from '../../templates';
import { addTemplate, addText, CAPTION_LOOKS, exportSrt, shortCaptions, styleCaptions, importSrt } from '../../state/commands';
import { hasTamil, thanglishTrack } from '../../state/ai';
import { session } from '../../state/session';
import { edit, finishGesture, select, useEditor, useProject } from '../../state/store';
import { Button, IconButton, Select } from '../../ui/controls';
import { isTouch } from '../../ui/device';
import { TemplateTile } from '../../ui/TemplateTile';

const PRESETS: [string, Partial<TextStyle>, number, React.CSSProperties][] = [
  ['Title', { content: 'Title', fontSize: 160 }, 0, { fontSize: 22, fontWeight: 700 }],
  ['Subtitle', { content: 'Subtitle', fontSize: 64, bold: false }, 0.15, { fontSize: 15 }],
  ['Lower third', { content: 'Name\nRole', fontSize: 56, align: 'left', backgroundOpacity: 0.75, backgroundPadding: 32, backgroundRadius: 4, animationIn: 'slide-up', animationOut: 'fade' }, 0.32, { fontSize: 13, background: '#000', padding: '2px 10px', borderRadius: 3 }],
  ['Outline', { content: 'Outline', fontSize: 150, outlineWidth: 8, outlineColor: '#e8b13d', animationIn: 'pop' }, 0, { fontSize: 20, fontWeight: 700, WebkitTextStroke: '1px #e8b13d' }],
  ['Shadow', { content: 'Shadow', fontSize: 140, shadowBlur: 24, shadowX: 8, shadowY: 8, animationIn: 'fade' }, 0, { fontSize: 20, fontWeight: 700, textShadow: '3px 3px 6px #000' }],
  ['Typewriter', { content: 'Typing this out', fontSize: 80, fontFamily: 'Consolas', bold: false, animationIn: 'typewriter', animationFrames: 45 }, 0, { fontSize: 14, fontFamily: 'Consolas, monospace' }],
];

/** The browser skips groups of subtitles that are out of sight, so long lists do not slow down playback. */
const GROUP = 10;

export function TextPanel() {
  const [group, setGroup] = useState<string>('all');
  const tracks = useProject((p) => p.tracks), texts = tracks.filter((t) => t.kind === 'text' && t.clips.length);
  return (
    <div className="p-3">
      <h3 className="mb-1.5 font-semibold">Add text</h3>
      <div className="mb-5 grid grid-cols-2 gap-2">{PRESETS.map(([n, style, y, css]) => <button key={n} type="button" onClick={() => addText(style, n, y)} className="grid h-16 place-items-center overflow-hidden rounded-lg bg-raised shadow-raised hover:bg-line"><span style={css}>{n}</span></button>)}</div>
      <h3 className="mb-1.5 font-semibold">Animated templates</h3>
      <div className="mb-3"><Select hideLabel label="Template type" value={group} onChange={setGroup} options={[['all', 'All types'], ...TEMPLATE_GROUPS.map((g) => [g, g] as const)]} /></div>
      {TEMPLATE_GROUPS.filter((g) => group === 'all' || g === group).map((g) => <section key={g} className="mb-4"><h4 className="mb-1.5 text-dim">{g}</h4><div className="grid grid-cols-2 gap-2">{TEMPLATES.filter((t) => t.group === g).map((t) => <TemplateTile key={t.name} template={t} onClick={() => addTemplate(t)} />)}</div></section>)}
      <div className="mb-1.5 flex items-center"><h3 className="flex-1 font-semibold">Subtitles</h3><IconButton icon={Import} label="Import SRT or VTT" onClick={importSrt} /></div>
      {!texts.length && <p className="text-dim">Import a subtitle file, or generate subtitles from speech under AI tools.</p>}
      {texts.map((t) => (
        <section key={t.id} className="mb-4">
          <div className="flex items-center text-dim"><Captions size={14} className="mr-1.5" aria-hidden /><span className="flex-1 truncate">{t.name}</span><IconButton icon={Download} label={`Export ${t.name} as SRT`} onClick={() => exportSrt(t.id)} /></div>
          <div className="my-1.5 grid grid-cols-2 gap-1">{Object.keys(CAPTION_LOOKS).map((l) => <Button key={l} className="h-7 px-2 " disabled={t.locked} onClick={() => styleCaptions(t.id, l)}>{l}</Button>)}<Button className="h-7 px-2 " disabled={t.locked} title="Split into captions of up to four words" onClick={() => shortCaptions(t.id)}>Shorten captions</Button>{hasTamil(t.clips) && <Button className="col-span-2 h-7 px-2" disabled={t.locked} title="Write the Tamil words in English letters" onClick={() => thanglishTrack(t.id)}>Convert to Thanglish</Button>}</div>
          {Array.from({ length: Math.ceil(t.clips.length / GROUP) }, (_, i) => <ul key={i} className="mb-1.5 grid gap-1.5 [content-visibility:auto]" style={{ containIntrinsicSize: `auto ${Math.min(GROUP, t.clips.length - i * GROUP) * (isTouch() ? 72 : 58)}px` }}>{t.clips.slice(i * GROUP, (i + 1) * GROUP).map((c) => <Cue key={c.id} clip={c} locked={t.locked} />)}</ul>)}
        </section>
      ))}
    </div>
  );
}

const Cue = memo(function Cue({ clip: c, locked }: { clip: Clip; locked: boolean }) {
  const fps = useProject((p) => p.settings.fps), on = useEditor((s) => s.selection.includes(c.id));
  return (
    <li className={`rounded-md p-1.5 ${on ? 'bg-raised outline outline-accent/60' : 'bg-bg'}`}>
      <Button variant="ghost" className="h-5 px-1 text-xs text-dim tabular-nums pointer-coarse:h-8" onClick={() => { session().seek(c.start); select([c.id]); }}>{formatTimecode(c.start, fps)} – {formatTimecode(clipEnd(c), fps)}</Button>
      <textarea aria-label={`Text at ${formatTimecode(c.start, fps)}`} disabled={locked} value={c.text!.content} onChange={(e) => edit('Edit text', (p) => editClips(p, [c.id], (d) => { d.text!.content = e.target.value; }), `text:${c.id}`)} onBlur={finishGesture} className="block field-sizing-content w-full resize-none overflow-hidden rounded bg-transparent px-1 leading-snug" />
    </li>
  );
});
