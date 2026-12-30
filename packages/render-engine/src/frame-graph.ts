import { clipEnd, fpsValue, framesToSeconds, sourceTimeUs, type Clip, type Project, type Transition } from '@ove/shared-types';
import { applyEasing, motionAt, valueAt } from '@ove/animation-engine';
import { activeTransition } from '@ove/transition-engine';
import { easeOut, letterType, overshoot, type LetterAnimation } from './letters';

export interface LayerNode {
  clip: Clip;
  relFrame: number;
  sourceUs: number;
  opacity: number;
  /** Centre offset in project pixels, y down. */
  x: number;
  y: number;
  /** Size of the cropped picture after fit and scale, in project pixels. */
  width: number;
  height: number;
  rotation: number;
  /** Movement over one frame as a fraction of the canvas, for motion blur. */
  velocity: [number, number];
  stabilize: { dx: number; dy: number; zoom: number } | null;
  /** Characters to draw; Infinity shows all. */
  visibleChars: number;
  /** Index of the word being spoken, or -1. */
  activeWord: number;
  /** Letters on their way in or out, or null when they are at rest. */
  letters: LetterAnimation | null;
}
export type TrackNode =
  | { kind: 'clip'; layer: LayerNode }
  | { kind: 'transition'; from: LayerNode | null; to: LayerNode | null; transition: Transition; progress: number; rawProgress: number };

/** Everything needed to draw one frame, computed without touching media or GPU. */
export function buildFrameGraph(p: Project, frame: number): TrackNode[] {
  const out: TrackNode[] = [];
  for (const track of p.tracks) {
    if (track.kind === 'audio' || track.hidden) continue;
    const tr = activeTransition(track, frame);
    if (tr) {
      out.push({
        kind: 'transition', transition: tr.transition, rawProgress: tr.progress, progress: applyEasing(tr.transition.easing, tr.progress),
        from: tr.from && layerFor(p, tr.from, frame), to: tr.to && layerFor(p, tr.to, frame),
      });
      continue;
    }
    const clip = track.clips.find((c) => c.start <= frame && clipEnd(c) > frame);
    if (clip) {
      const layer = layerFor(p, clip, frame);
      if (layer.opacity > 0 && layer.width > 0 && layer.height > 0) out.push({ kind: 'clip', layer });
    }
  }
  return out;
}

/** Shares a caption's time between its words by length, which tracks speech closely for short captions. */
export function wordAt(text: string, progress: number): number {
  const w = (text.match(/\S+/g) ?? []).map((x) => [...x].length + 2), total = w.reduce((a, b) => a + b, 0);
  let sum = 0;
  for (let i = 0; i < w.length; i++) if ((sum += w[i]!) / total > progress) return i;
  return w.length - 1;
}

function layerFor(p: Project, clip: Clip, frame: number): LayerNode {
  const rel = frame - clip.start;
  const { width: cw, height: ch, fps } = p.settings;
  const media = clip.mediaId ? p.media[clip.mediaId] : undefined;
  const t = clip.transform;
  const at = (f: number) => ({ x: valueAt(clip, 'x', f), y: valueAt(clip, 'y', f) });
  const pos = at(rel), next = at(rel + 1);

  const srcW = clip.kind === 'text' ? cw : media?.width || cw;
  const srcH = clip.kind === 'text' ? ch : media?.height || ch;
  const w = Math.max(1e-3, srcW * (1 - t.crop.left - t.crop.right));
  const h = Math.max(1e-3, srcH * (1 - t.crop.top - t.crop.bottom));
  let fw = cw, fh = ch;
  if (clip.kind === 'text') { fw = w; fh = h; }
  else if (t.fit !== 'stretch') {
    const k = t.fit === 'contain' ? Math.min(cw / w, ch / h) : Math.max(cw / w, ch / h);
    fw = w * k; fh = h * k;
  }

  let scale = valueAt(clip, 'scale', rel), opacity = valueAt(clip, 'opacity', rel), x = pos.x, y = pos.y, turn = 0, visibleChars = Infinity, letters: LetterAnimation | null = null;
  const s = clip.text;
  if (s) {
    const n = Math.min(s.animationFrames, Math.max(1, Math.floor(clip.duration / 2)));
    const i = Math.min(1, (rel + 1) / n), o = Math.min(1, (clip.duration - rel) / n);
    const ease = easeOut(i), typeIn = letterType(s.animationIn), typeOut = letterType(s.animationOut);
    if (typeIn && i < 1) letters = { type: typeIn, p: i, out: false };
    else if (typeOut && o < 1) letters = { type: typeOut, p: o, out: true };
    if (s.animationIn === 'fade') opacity *= i;
    else if (s.animationIn === 'slide-up') { opacity *= i; y += (1 - ease) * ch * 0.12; }
    else if (s.animationIn === 'pop') { opacity *= Math.min(1, i * 2); scale *= overshoot(i); }
    else if (s.animationIn === 'slide-left' || s.animationIn === 'slide-right') { opacity *= Math.min(1, i * 2); x += (1 - ease) * cw * (s.animationIn === 'slide-left' ? 0.3 : -0.3); }
    else if (s.animationIn === 'slam') { opacity *= Math.min(1, i * 2.5); scale *= 1 + 2.2 * (1 - i) ** 4; }
    else if (s.animationIn === 'swing') { opacity *= Math.min(1, i * 3); turn = -28 * Math.exp(-4 * i) * Math.cos(i * 9.42) * (1 - i); }
    else if (s.animationIn === 'typewriter') visibleChars = i >= 1 ? Infinity : Math.floor(i * [...s.content].length);
    else if (s.animationIn === 'word-reveal' && i < 1) {
      const words = s.content.match(/\s*\S+/g) ?? [];
      visibleChars = [...words.slice(0, Math.ceil(i * words.length)).join('')].length;
    }
    if (s.animationOut === 'fade') opacity *= o;
    else if (s.animationOut === 'slide-down') { opacity *= o; y += (1 - o) ** 2 * ch * 0.12; }
    else if (s.animationOut === 'shrink') { opacity *= o; scale *= o; }
    else if (s.animationOut === 'slide-left' || s.animationOut === 'slide-right') { opacity *= o; x += (1 - easeOut(o)) * cw * (s.animationOut === 'slide-left' ? -0.3 : 0.3); }
    else if (s.animationOut === 'zoom') { opacity *= o; scale *= 1 + (1 - o) ** 2 * 1.5; }
  }

  const sourceUs = clip.kind === 'image' || clip.kind === 'text' ? 0
    : Math.min(Math.max(0, sourceTimeUs(clip, rel, fps)), Math.max(0, (media?.durationUs || Infinity) - 1));
  // Project time, so split pieces stay in step.
  const mo = motionAt(clip.motion, framesToSeconds(frame, fps));
  scale *= mo.scale; opacity *= mo.opacity;
  const size = clip.kind === 'text' ? [(clip.text?.fontSize ?? 100) * 1.6, (clip.text?.fontSize ?? 100) * 1.6] : [fw * scale, fh * scale];
  return {
    clip, relFrame: rel, sourceUs, opacity, x: x + mo.dx * size[0]!, y: y + mo.dy * size[1]!, rotation: valueAt(clip, 'rotation', rel) + mo.rotation + turn,
    width: fw * scale * t.scaleX, height: fh * scale * t.scaleY,
    velocity: [((next.x - pos.x) / cw) * (fpsValue(fps) / 30), (-(next.y - pos.y) / ch) * (fpsValue(fps) / 30)],
    stabilize: stabilizationAt(clip, sourceUs), visibleChars, letters, activeWord: s && s.highlight !== 'none' ? wordAt(s.content, (rel + 0.5) / clip.duration) : -1,
  };
}

function stabilizationAt(clip: Clip, us: number): LayerNode['stabilize'] {
  const st = clip.stabilization;
  if (!st?.enabled || !st.samples.length) return null;
  const s = st.samples;
  let lo = 0, hi = s.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m]![0] <= us) lo = m; else hi = m - 1; }
  const a = s[lo]!, b = s[Math.min(lo + 1, s.length - 1)]!;
  const k = b[0] > a[0] ? Math.min(1, Math.max(0, (us - a[0]) / (b[0] - a[0]))) : 0;
  return { dx: a[1] + (b[1] - a[1]) * k, dy: a[2] + (b[2] - a[2]) * k, zoom: st.zoom };
}
