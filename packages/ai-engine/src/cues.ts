export interface Segment { start: number; end: number; text: string }
const MAX = 42;

/** Splits long recognized segments into readable subtitle cues, sharing time by length. */
export function toCues(segments: readonly Segment[], maxChars = MAX * 2): Segment[] {
  const out: Segment[] = [];
  for (const s of segments) {
    const words = s.text.trim().split(/\s+/).filter(Boolean), parts: string[] = [];
    for (const w of words) { const last = parts.at(-1); if (last !== undefined && last.length + w.length < maxChars && !/[.!?।]$/.test(last)) parts[parts.length - 1] = `${last} ${w}`; else parts.push(w); }
    const total = parts.reduce((n, p) => n + p.length, 0);
    let at = s.start;
    for (const p of parts) { const end = at + ((s.end - s.start) * p.length) / total; if (end > at) out.push({ start: at, end, text: p }); at = end; }
  }
  return out;
}

/** Splits narration at sentence ends, then at commas or spaces, so the voice model never truncates. */
export function splitNarration(text: string, max = 280): string[] {
  const out: string[] = [];
  for (const s of text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*["')\]]*\s*/g) ?? []) {
    let rest = s.trim();
    while (rest.length > max) { const cut = Math.max(rest.lastIndexOf(', ', max) + 1, 0) || rest.lastIndexOf(' ', max); const n = cut > 0 ? cut : max; out.push(rest.slice(0, n).trim()); rest = rest.slice(n).trim(); }
    if (!rest) continue;
    const last = out.at(-1);
    if (last && last.length + rest.length < max / 2) out[out.length - 1] = `${last} ${rest}`; else out.push(rest);
  }
  return out;
}

/** Stretches of sound separated by pauses, in seconds. Steady background noise counts as silence. */
export function voicedSpans(audio: Float32Array, rate: number): [number, number][] {
  const step = Math.max(1, Math.round(rate * 0.03)), n = Math.floor(audio.length / step), level = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let j = i * step; j < (i + 1) * step; j++) e += audio[j]! ** 2; level[i] = Math.sqrt(e / step); }
  const sorted = level.slice().sort(), at = (q: number) => sorted[Math.floor(q * (n - 1))] ?? 0, loud = at(0.95);
  if (loud < 0.002) return [];
  const limit = Math.max(0.0015, Math.min(at(0.1) * 2.5, loud * 0.4), loud * 0.06), out: [number, number][] = [], s = step / rate;
  for (let i = 0; i < n; i++) {
    if (level[i]! < limit) continue;
    const last = out.at(-1);
    if (last && i * s - last[1] < 0.25) last[1] = (i + 1) * s; else out.push([i * s, (i + 1) * s]);
  }
  return out.filter(([a, b]) => b - a >= 0.1);
}

/**
 * Times text for models that do not say when words are spoken: words are shared out over the
 * voiced parts by length, and a cue that would change near a pause changes at the pause.
 */
export function spreadText(text: string, spans: readonly (readonly [number, number])[], maxChars = 48): Segment[] {
  const parts: string[] = [], voiced = spans.reduce((n, [a, b]) => n + b - a, 0);
  for (const w of text.trim().split(/\s+/).filter(Boolean)) { const last = parts.at(-1); if (last !== undefined && last.length + w.length < maxChars && !/[.!?]$/.test(last)) parts[parts.length - 1] = `${last} ${w}`; else parts.push(w); }
  if (!parts.length || !(voiced > 0)) return [];
  const total = parts.reduce((n, p) => n + p.length, 0), pauses: number[] = [];
  for (const [a, b] of spans) pauses.push((pauses.at(-1) ?? 0) + b - a);
  /** Turns seconds of speech into seconds of audio. At a pause, a cue ends before it and the next starts after it. */
  const clock = (v: number, starting: boolean) => {
    let left = v;
    for (const [i, [a, b]] of spans.entries()) { const d = b - a; if (left < d - 1e-6 || (!starting && left <= d + 1e-6) || i === spans.length - 1) return Math.min(b, a + left); left -= d; }
    return spans.at(-1)![1];
  };
  const out: Segment[] = [];
  let chars = 0, from = 0;
  for (const [i, p] of parts.entries()) {
    chars += p.length;
    const even = (voiced * chars) / total, near = pauses.reduce((b, x) => (Math.abs(x - even) < Math.abs(b - even) ? x : b), Infinity);
    const to = i === parts.length - 1 ? voiced : Math.abs(near - even) < 0.6 && near > from + 0.3 && near < voiced - 0.1 ? near : even;
    out.push({ start: clock(from, true), end: clock(to, false), text: p });
    from = to;
  }
  return out.filter((s) => s.end > s.start);
}
