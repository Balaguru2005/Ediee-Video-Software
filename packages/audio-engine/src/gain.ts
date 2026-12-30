import { clipEnd, fpsValue, type Clip, type Project, type Track } from '@ove/shared-types';
import { valueAt } from '@ove/animation-engine';
import { transitionWindows } from '@ove/transition-engine';

export interface AudibleClip {
  clip: Clip;
  track: Track;
  /** Audible range in frames, including the crossfade overlap. */
  from: number;
  to: number;
  crossIn: [number, number] | null;
  crossOut: [number, number] | null;
}

export function audibleClips(p: Project): AudibleClip[] {
  const out: AudibleClip[] = [];
  for (const track of p.tracks) {
    if (track.muted || track.volume <= 0) continue;
    const windows = transitionWindows(track);
    for (const clip of track.clips) {
      const media = clip.mediaId ? p.media[clip.mediaId] : undefined;
      if (!media?.hasAudio || clip.audio.muted) continue;
      const i = windows.find((w) => w.to === clip), o = windows.find((w) => w.from === clip);
      out.push({ clip, track, from: i ? Math.min(i.start, clip.start) : clip.start, to: o ? Math.max(o.end, clipEnd(clip)) : clipEnd(clip), crossIn: i ? [i.start, i.end] : null, crossOut: o ? [o.start, o.end] : null });
    }
  }
  return out;
}

export const DUCK_GAIN = 0.25;
const DUCK_RAMP_SEC = 0.3;

/** Frame ranges where a duck-source track is playing. */
export const duckRanges = (p: Project): [number, number][] =>
  p.tracks.filter((t) => t.duckSource && !t.muted).flatMap((t) => t.clips.filter((c) => !c.audio.muted && c.mediaId && p.media[c.mediaId]?.hasAudio).map((c): [number, number] => [c.start, clipEnd(c)]));

/** Total gain of a clip at a (fractional) project frame. */
export function gainAt(p: Project, a: AudibleClip, frame: number, ducks: readonly [number, number][]): number {
  const { clip: c } = a, rel = frame - c.start;
  if (frame < a.from || frame >= a.to) return 0;
  let g = valueAt(c, 'volume', rel) * a.track.volume;
  if (c.audio.fadeIn > 0) g *= Math.min(1, Math.max(0, rel / c.audio.fadeIn));
  if (c.audio.fadeOut > 0) g *= Math.min(1, Math.max(0, (c.duration - rel) / c.audio.fadeOut));
  const k = (w: [number, number]) => Math.min(1, Math.max(0, (frame - w[0]) / (w[1] - w[0])));
  if (a.crossIn) g *= Math.sin((k(a.crossIn) * Math.PI) / 2);
  if (a.crossOut) g *= Math.cos((k(a.crossOut) * Math.PI) / 2);
  if (c.audio.duck && !a.track.duckSource) {
    const ramp = DUCK_RAMP_SEC * fpsValue(p.settings.fps);
    let near = 0;
    for (const [s, e] of ducks) near = Math.max(near, Math.min(1, Math.max(0, 1 - Math.max(s - frame, frame - e, 0) / ramp)));
    g *= 1 - near * (1 - DUCK_GAIN);
  }
  return g;
}
