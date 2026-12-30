import type { Clip, TextStyle } from '@ove/shared-types';
import { editSelected, importFont } from '../../state/commands';
import { finishGesture, useProject } from '../../state/store';
import { Button, Check, Color, Section, Select, Slider } from '../../ui/controls';

const FONTS = ['Arial', 'Segoe UI', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Impact', 'Courier New', 'Consolas', 'Nirmala UI'];

export function TextSection({ clip }: { clip: Clip }) {
  const s = clip.text!, media = useProject((p) => p.media), fonts = Object.values(media).filter((m) => m.kind === 'font');
  const set = (patch: Partial<TextStyle>, key?: string) => editSelected('Edit text', (d) => { if (d.text) Object.assign(d.text, patch); }, key ? `text:${key}:${clip.id}` : null);
  const S = (label: string, k: keyof TextStyle, min: number, max: number, reset: number, step = 1) => <Slider label={label} value={s[k] as number} min={min} max={max} step={step} reset={reset} onChange={(v) => set({ [k]: v }, k)} onEnd={finishGesture} />;
  const Col = (label: string, k: keyof TextStyle) => <Color label={label} value={s[k] as string} onChange={(v) => set({ [k]: v }, k)} onEnd={finishGesture} />;
  return (
    <>
      <div className="border-b border-line p-3"><textarea aria-label="Text" value={s.content} rows={3} onChange={(e) => set({ content: e.target.value }, 'content')} onBlur={finishGesture} className="w-full resize-y rounded bg-bg p-2 text-sm" /></div>
      <Section title="Style">
        <Select label="Font" value={s.fontMediaId ? `m:${s.fontMediaId}` : s.fontFamily} options={[...FONTS.map((f) => [f, f] as const), ...fonts.map((f) => [`m:${f.id}`, f.name] as const)]} onChange={(v) => set(v.startsWith('m:') ? { fontMediaId: v.slice(2) } : { fontMediaId: null, fontFamily: v })} />
        <Button className="my-1 w-full" onClick={async () => { const f = await importFont(); if (f?.kind === 'font') set({ fontMediaId: f.id }); }}>Import font</Button>
        {S('Size', 'fontSize', 8, 500, 96)}{Col('Color', 'color')}
        <Check label="Gradient" checked={s.gradientColor !== null} onChange={(on) => set({ gradientColor: on ? '#e8b13d' : null })} />{s.gradientColor !== null && Col('Blend into', 'gradientColor')}
        <Select label="Alignment" value={s.align} options={[['left', 'Left'], ['center', 'Center'], ['right', 'Right']]} onChange={(align) => set({ align })} />
        <div className="flex gap-4"><Check label="Bold" checked={s.bold} onChange={(bold) => set({ bold })} /><Check label="Italic" checked={s.italic} onChange={(italic) => set({ italic })} /></div>
        {S('Spacing', 'letterSpacing', -20, 100, 0, 0.5)}{S('Line height', 'lineHeight', 0.5, 3, 1.2, 0.05)}{S('Wrap width', 'maxWidth', 0.05, 1, 0.9, 0.01)}
      </Section>
      <Section title="Outline and shadow" open={false}>{S('Outline', 'outlineWidth', 0, 40, 0, 0.5)}{Col('Outline color', 'outlineColor')}{S('Shadow blur', 'shadowBlur', 0, 100, 0)}{S('Shadow X', 'shadowX', -100, 100, 0)}{S('Shadow Y', 'shadowY', -100, 100, 0)}{Col('Shadow color', 'shadowColor')}</Section>
      <Section title="Background" open={false}>{S('Opacity', 'backgroundOpacity', 0, 1, 0, 0.01)}{Col('Fill color', 'backgroundColor')}{S('Padding', 'backgroundPadding', 0, 200, 24)}{S('Roundness', 'backgroundRadius', 0, 200, 12)}</Section>
      <Section title="Text animation">
        <Select label="In" value={s.animationIn} options={[['none', 'None'], ['fade', 'Fade'], ['slide-up', 'Slide up'], ['pop', 'Pop'], ['typewriter', 'Typewriter'], ['word-reveal', 'Word by word'], ['slide-left', 'Slide left'], ['slide-right', 'Slide right'], ['slam', 'Slam'], ['swing', 'Swing'], ['letters-rise', 'Letters rise'], ['letters-pop', 'Letters pop'], ['letters-drop', 'Letters drop'], ['letters-spin', 'Letters spin'], ['letters-focus', 'Letters focus'], ['spread', 'Close in'], ['decode', 'Decode'], ['curtain', 'Curtain']]} onChange={(animationIn) => set({ animationIn })} />
        <Select label="Out" value={s.animationOut} options={[['none', 'None'], ['fade', 'Fade'], ['slide-down', 'Slide down'], ['shrink', 'Shrink'], ['slide-left', 'Slide left'], ['slide-right', 'Slide right'], ['zoom', 'Zoom past'], ['letters-fall', 'Letters fall'], ['letters-focus', 'Letters blur'], ['spread', 'Spread out'], ['decode', 'Scramble'], ['curtain', 'Curtain']]} onChange={(animationOut) => set({ animationOut })} />
        {S('Frames', 'animationFrames', 1, 120, 15)}
        <Select label="Spoken word" value={s.highlight} options={[['none', 'No highlight'], ['color', 'Change color'], ['box', 'Box behind'], ['pop', 'Grow'], ['only', 'One word at a time']]} onChange={(highlight) => set({ highlight })} />
        {s.highlight !== 'none' && s.highlight !== 'only' && Col('Highlight color', 'highlightColor')}
      </Section>
    </>
  );
}
