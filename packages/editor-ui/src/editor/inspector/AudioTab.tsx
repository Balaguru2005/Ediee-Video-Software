import { defaultAudio, type AudioSettings, type Clip } from '@ove/shared-types';
import { editSelected } from '../../state/commands';
import { finishGesture, useProject } from '../../state/store';
import { Button, Check, Section, Select, Slider } from '../../ui/controls';
import { Animated } from './Animated';

/** Voice and space looks built from the controls below, so each stays adjustable. */
const NEUTRAL = { pitch: 0, eqLow: 0, eqMid: 0, eqHigh: 0, reverb: 0, echo: 0, echoDelay: 0.3, voice: 'none', drive: 0, lofi: 0, vinyl: 0 } satisfies Partial<AudioSettings>;
const LOOKS: Record<string, Partial<AudioSettings>> = {
  Natural: {}, 'Phone call': { eqLow: -24, eqMid: 9, eqHigh: -18 }, 'Old radio': { eqLow: -18, eqMid: 7, eqHigh: -10, reverb: 0.06 }, Loudhailer: { eqLow: -20, eqMid: 14, eqHigh: -4, echo: 0.2, echoDelay: 0.09 },
  Robot: { voice: 'robot' }, Whisper: { voice: 'whisper', eqHigh: 4 }, Overdriven: { drive: 0.5 }, 'Lo-fi tape': { lofi: 0.55, eqHigh: -4 }, 'Worn record': { vinyl: 0.7, lofi: 0.15, eqLow: -4 },
  'Tiny voice': { pitch: 8, eqLow: -4 }, 'Giant voice': { pitch: -7, eqLow: 5 }, 'Small room': { reverb: 0.15 }, 'Large hall': { reverb: 0.45, eqHigh: -2 }, Cathedral: { reverb: 0.85, eqHigh: -4 },
  Arena: { reverb: 0.5, echo: 0.35, echoDelay: 0.38 }, Underwater: { eqLow: 6, eqMid: -10, eqHigh: -24, reverb: 0.2 }, 'More bass': { eqLow: 7 }, 'More treble': { eqHigh: 6 },
};

export function AudioTab({ clip }: { clip: Clip }) {
  const a = clip.audio, { num, den } = useProject((p) => p.settings.fps), fps = num / den, sec = clip.duration / fps;
  const set = (label: string, patch: Partial<AudioSettings>, key?: string) => editSelected(label, (d) => { Object.assign(d.audio, patch); }, key ? `audio:${key}:${clip.id}` : null);
  const S = (label: string, k: keyof AudioSettings, min: number, max: number, reset: number, step = 0.01) => <Slider label={label} value={a[k] as number} min={min} max={max} step={step} reset={reset} onChange={(v) => set(label, { [k]: v }, k)} onEnd={finishGesture} />;
  const F = (label: string, k: 'fadeIn' | 'fadeOut') => <Slider label={label} value={a[k] / fps} min={0} max={Math.min(10, sec)} reset={0} onChange={(v) => set(label, { [k]: Math.round(v * fps) }, k)} onEnd={finishGesture} />;
  return (
    <>
      <Section title="Level" actions={<Button variant="ghost" className="h-6 px-2 text-xs text-dim" onClick={() => editSelected('Reset audio', (d) => { d.audio = defaultAudio(); delete d.keyframes.volume; })}>Reset</Button>}>
        <Animated clip={clip} prop="volume" label="Volume" min={0} max={4} reset={1} />
        {S('Pan', 'pan', -1, 1, 0)}{F('Fade in (s)', 'fadeIn')}{F('Fade out (s)', 'fadeOut')}
        <Check label="Mute" checked={a.muted} onChange={(muted) => set('Mute clip', { muted })} />
        <Check label="Lower under voice (ducking)" checked={a.duck} onChange={(duck) => set('Ducking', { duck })} />
        {a.duck && <p className="text-dim">Mark the voice track as a source in the mixer, under Audio.</p>}
      </Section>
      <Section title="Voice and space"><div className="grid grid-cols-2 gap-1.5">{Object.entries(LOOKS).map(([name, look]) => <Button key={name} onClick={() => set(name, { ...NEUTRAL, ...look })}>{name}</Button>)}</div></Section>
      <Section title="Clean up">{S('Reduce noise', 'noiseReduction', 0, 1, 0, 0.05)}<Check label="Enhance voice" checked={a.voiceEnhance} onChange={(voiceEnhance) => set('Enhance voice', { voiceEnhance })} /></Section>
      <Section title="Character">
        <Select<AudioSettings['voice']> label="Voice" value={a.voice} options={[['none', 'Original'], ['robot', 'Robot'], ['whisper', 'Whisper']]} onChange={(voice) => set('Voice', { voice })} />
        {S('Distortion', 'drive', 0, 1, 0, 0.05)}{S('Lo-fi', 'lofi', 0, 1, 0, 0.05)}{S('Record noise', 'vinyl', 0, 1, 0, 0.05)}
        <Check label="Even out loudness" checked={a.loudness} onChange={(loudness) => set('Loudness', { loudness })} />
      </Section>
      <Section title="Equalizer (dB)">{S('Low', 'eqLow', -24, 24, 0, 0.5)}{S('Mid', 'eqMid', -24, 24, 0, 0.5)}{S('High', 'eqHigh', -24, 24, 0, 0.5)}</Section>
      <Section title="Effects">{S('Pitch', 'pitch', -24, 24, 0, 1)}{S('Reverb', 'reverb', 0, 1, 0)}{S('Echo', 'echo', 0, 1, 0)}{S('Echo delay (s)', 'echoDelay', 0.02, 2, 0.3)}</Section>
    </>
  );
}
