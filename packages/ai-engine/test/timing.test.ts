import { expect, it } from 'vitest';
import { spreadText, voicedSpans } from '../src';

const RATE = 16000;
/** Tone where someone "speaks", faint noise elsewhere. */
const speech = (seconds: number, spoken: [number, number][], noise = 0.002) => Float32Array.from({ length: seconds * RATE }, (_, i) => { const t = i / RATE; return (spoken.some(([a, b]) => t >= a && t < b) ? 0.3 * Math.sin(t * 1400) : 0) + noise * Math.sin(i * 12.9898); });

it('finds speech between pauses, also over background noise', () => {
  for (const noise of [0, 0.002, 0.03]) {
    const s = voicedSpans(speech(10, [[1, 4], [6, 9]], noise), RATE);
    expect(s).toHaveLength(2);
    [1, 4, 6, 9].forEach((t, i) => expect(Math.abs(s.flat()[i]! - t)).toBeLessThan(0.07));
  }
  expect(voicedSpans(new Float32Array(RATE * 3), RATE)).toEqual([]);
  expect(voicedSpans(new Float32Array(0), RATE)).toEqual([]);
});
it('times text to the speech and changes cues at the pause', () => {
  const c = spreadText('இது முதல் வாக்கியம். இது அடுத்த வாக்கியம்.', [[1, 4], [6, 9]]);
  expect(c).toEqual([{ start: 1, end: 4, text: 'இது முதல் வாக்கியம்.' }, { start: 6, end: 9, text: 'இது அடுத்த வாக்கியம்.' }]);
});
it('keeps every word, in order, without overlaps', () => {
  const text = 'vaarthai '.repeat(60).trim(), c = spreadText(text, [[0.5, 3], [3.4, 8], [9, 15], [15.5, 19]]);
  expect(c.map((x) => x.text).join(' ')).toBe(text);
  c.forEach((x, i) => { expect(x.end).toBeGreaterThan(x.start); if (i) expect(x.start).toBeGreaterThanOrEqual(c[i - 1]!.end); expect(x.text.length).toBeLessThanOrEqual(48); });
  expect([c[0]!.start, c.at(-1)!.end]).toEqual([0.5, 19]);
  expect(spreadText('', [[0, 1]])).toEqual([]);
  expect(spreadText('வணக்கம்', [])).toEqual([]);
});
