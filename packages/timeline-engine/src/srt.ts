import { clipEnd, createClip, defaultText, framesToUs, usToFrames, type Clip, type Rational } from '@ove/shared-types';

export interface Cue { startUs: number; endUs: number; text: string }
const TIME = /(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})\s*-->\s*(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/;

/** Accepts SRT and simple WebVTT. */
export function parseSrt(src: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/)) {
    const lines = block.split('\n'), i = lines.findIndex((l) => TIME.test(l));
    if (i < 0) continue;
    const m = TIME.exec(lines[i]!)!.slice(1), t = (o: number) => ((+(m[o] ?? 0) * 60 + +m[o + 1]!) * 60 + +m[o + 2]!) * 1e6 + +m[o + 3]!.padEnd(3, '0') * 1000;
    const text = lines.slice(i + 1).join('\n').replace(/<[^>]*>|\{\\[^}]*\}/g, '').trim();
    if (text && t(4) > t(0)) cues.push({ startUs: t(0), endUs: t(4), text });
  }
  if (!cues.length) throw new Error('No subtitles were found in this file.');
  return cues.sort((a, b) => a.startUs - b.startUs);
}

export function formatSrt(cues: readonly Cue[]): string {
  const f = (us: number) => {
    const ms = Math.round(us / 1000), p = (v: number, n = 2) => String(Math.floor(v)).padStart(n, '0');
    return `${p(ms / 3.6e6)}:${p((ms / 60000) % 60)}:${p((ms / 1000) % 60)},${p(ms % 1000, 3)}`;
  };
  return cues.map((c, i) => `${i + 1}\n${f(c.startUs)} --> ${f(c.endUs)}\n${c.text}\n`).join('\n');
}

export const clipsToCues = (clips: readonly Clip[], r: Rational): Cue[] =>
  clips.filter((c) => c.text?.content.trim()).map((c) => ({ startUs: framesToUs(c.start, r), endUs: framesToUs(clipEnd(c), r), text: c.text!.content }));

/** Subtitle clips styled for the canvas; overlapping cues are shortened so they fit one track. */
export function cuesToClips(cues: readonly Cue[], r: Rational, canvas: { width: number; height: number }): Clip[] {
  const out: Clip[] = [], size = Math.round(Math.min(canvas.width, canvas.height) * 0.05);
  for (const q of cues) {
    const prev = out.at(-1), start = Math.max(usToFrames(q.startUs, r), prev ? prev.start + 1 : 0);
    if (prev && clipEnd(prev) > start) prev.duration = start - prev.start;
    const c = createClip({ kind: 'text', name: 'Subtitle', start, duration: Math.max(1, usToFrames(q.endUs, r) - start) });
    c.text = { ...defaultText(q.text), fontSize: size, outlineWidth: Math.max(2, Math.round(size * 0.07)), maxWidth: 0.8 };
    c.transform.y = Math.round(canvas.height * 0.38);
    out.push(c);
  }
  return out;
}
