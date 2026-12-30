import { produce } from 'immer';
import { newId, type Project } from '@ove/shared-types';

/** Breaks long captions on a text track into short ones, sharing time by length. */
export function splitCaptions(p: Project, trackId: string, maxWords = 4): Project {
  return produce(p, (d) => {
    const t = d.tracks.find((x) => x.id === trackId);
    if (!t || t.locked) return;
    t.clips = t.clips.flatMap((c) => {
      const words = c.text?.content.match(/\S+/g) ?? [], n = Math.min(Math.ceil(words.length / maxWords), c.duration);
      if (n < 2) return [c];
      // Even groups avoid leaving one lonely word at the end.
      const parts = Array.from({ length: n }, (_, i) => words.slice(Math.round((i * words.length) / n), Math.round(((i + 1) * words.length) / n)).join(' '));
      const size = parts.reduce((s, x) => s + x.length + 2, 0), src = JSON.stringify(c);
      let used = 0, from = 0;
      return parts.map((content, i) => {
        used += content.length + 2;
        const to = i === n - 1 ? c.duration : Math.min(c.duration - (n - 1 - i), Math.max(from + 1, Math.round((used / size) * c.duration))), x = JSON.parse(src) as typeof c;
        Object.assign(x, { id: i ? newId() : c.id, start: c.start + from, duration: to - from });
        x.text!.content = content;
        if (i) x.transitionIn = null;
        if (i < n - 1) x.transitionOut = null;
        from = to;
        return x;
      });
    });
  });
}
