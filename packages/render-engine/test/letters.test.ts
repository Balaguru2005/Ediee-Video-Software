import { expect, it } from 'vitest';
import { createClip, createProject, defaultText, textStyleSchema } from '@ove/shared-types';
import { buildFrameGraph } from '../src/frame-graph';
import { letterState, letterType, letterUnits } from '../src/letters';

const ALL = [...textStyleSchema.shape.animationIn.options, ...textStyleSchema.shape.animationOut.options].flatMap((a) => letterType(a) ?? []);

it('letters start hidden, end at rest, and the first one leads', () => {
  expect(ALL.length).toBe(13);
  for (const type of ALL) for (const out of [false, true]) {
    for (const at of [0, 0.5, 1]) {
      expect(letterState({ type, p: 0, out }, at).opacity, type).toBe(0);
      expect(letterState({ type, p: 1, out }, at), type).toEqual({ dy: 0, spread: 0, scale: 1, rotation: 0, opacity: 1, blur: 0, scrambled: false });
    }
  }
  expect(letterState({ type: 'letters-rise', p: 0.4, out: false }, 0).opacity).toBeGreaterThan(letterState({ type: 'letters-rise', p: 0.4, out: false }, 1).opacity);
  expect(letterState({ type: 'letters-fall', p: 0.6, out: true }, 0).opacity).toBeLessThan(letterState({ type: 'letters-fall', p: 0.6, out: true }, 1).opacity);
});
it('keeps Tamil letters with their signs and joined scripts whole', () => {
  expect(letterUnits('வா கதை').map((u) => u.text)).toEqual(['வா', 'க', 'தை']);
  expect(letterUnits('مرحبا بك').map((u) => u.text)).toEqual(['مرحبا', 'بك']);
  expect(letterUnits('a b')).toEqual([{ text: 'a', at: 0 }, { text: 'b', at: 2 }]);
});
it('animates letters only at the ends of a clip', () => {
  const p = createProject('t'), clip = createClip({ kind: 'text', start: 0, duration: 60 });
  clip.text = { ...defaultText('Hi'), animationIn: 'letters-rise', animationOut: 'curtain', animationFrames: 10 };
  p.tracks[1]!.clips.push(clip);
  const at = (f: number) => { const n = buildFrameGraph(p, f)[0]!; return n.kind === 'clip' ? n.layer.letters : undefined; };
  expect(at(0)).toEqual({ type: 'letters-rise', p: 0.1, out: false });
  expect(at(30)).toBeNull();
  expect(at(59)).toEqual({ type: 'curtain', p: 0.1, out: true });
});
