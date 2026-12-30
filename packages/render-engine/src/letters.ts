import type { TextStyle } from '@ove/shared-types';

type LetterType = 'letters-rise' | 'letters-pop' | 'letters-drop' | 'letters-spin' | 'letters-focus' | 'letters-fall' | 'spread' | 'decode' | 'curtain';
/** Letters arriving (p rises to 1) or leaving (p falls to 0), drawn one by one. */
export interface LetterAnimation { type: LetterType; p: number; out: boolean }
/** Offsets and blur are in letter heights; `spread` is how far from the line's centre, as a share of the distance. */
export interface LetterState { dy: number; spread: number; scale: number; rotation: number; opacity: number; blur: number; scrambled: boolean }

const TYPES: ReadonlySet<string> = new Set<LetterType>(['letters-rise', 'letters-pop', 'letters-drop', 'letters-spin', 'letters-focus', 'letters-fall', 'spread', 'decode', 'curtain']);
export const letterType = (a: TextStyle['animationIn'] | TextStyle['animationOut']) => (TYPES.has(a) ? (a as LetterType) : null);

export const easeOut = (q: number) => 1 - (1 - q) ** 3;
export const overshoot = (q: number) => 1 + 2.70158 * (q - 1) ** 3 + 1.70158 * (q - 1) ** 2;
function bounce(q: number): number {
  if (q < 0.5) return 4 * q * q;
  if (q < 0.8) return 1 - 0.18 * (1 - ((q - 0.65) / 0.15) ** 2);
  return 1 - 0.05 * (1 - ((q - 0.9) / 0.1) ** 2);
}

/** `at` is the letter's place in the text, 0 to 1. The first letter leads both ways. */
export function letterState({ type, p, out }: LetterAnimation, at: number): LetterState {
  const lag = type === 'spread' ? 0 : 1.6, q = Math.min(1, Math.max(0, p * (1 + lag) - (out ? 1 - at : at) * lag)), e = easeOut(q);
  const s: LetterState = { dy: 0, spread: 0, scale: 1, rotation: 0, opacity: 1, blur: 0, scrambled: false };
  if (q >= 1) return s;
  s.opacity = q;
  switch (type) {
    case 'letters-rise': case 'letters-fall': s.dy = (1 - e) * 0.7; break;
    case 'letters-pop': s.scale = Math.max(0, overshoot(q)); s.opacity = Math.min(1, q * 3); break;
    case 'letters-drop': s.dy = (bounce(q) - 1) * 1.3; s.opacity = Math.min(1, q * 4); break;
    case 'letters-spin': s.rotation = (e - 1) * 1.8; s.scale = e; break;
    case 'letters-focus': s.blur = (1 - q) * 0.3; s.scale = 1 + (1 - e) * 0.25; break;
    case 'spread': s.spread = (1 - e) * 0.45; break;
    case 'decode': s.scrambled = true; s.opacity = q > 0 ? 1 : 0; break;
    case 'curtain': s.dy = (1 - e) * 1.25; s.opacity = q > 0 ? 1 : 0; break;
  }
  return s;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
/** Pieces that can move apart: whole letters with their signs, or whole words in scripts whose letters join. */
export function letterUnits(line: string): { text: string; at: number }[] {
  if (/[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}]/u.test(line)) return [...line.matchAll(/\S+/g)].map((m) => ({ text: m[0], at: m.index }));
  return [...graphemes.segment(line)].filter((g) => g.segment.trim()).map((g) => ({ text: g.segment, at: g.index }));
}
