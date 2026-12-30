import { produce, type Draft } from 'immer';
import { clipSourceSpanUs, framesToUs, type AnimatableProperty, type Clip, type Easing, type Project } from '@ove/shared-types';
import { baseValue, valueAt } from '@ove/animation-engine';
import { findClip, sourceDurationUs } from './query';

/** Applies a recipe to unlocked clips. */
export function editClips(p: Project, ids: string[], recipe: (c: Draft<Clip>) => void): Project {
  const set = new Set(ids);
  return produce(p, (d) => {
    for (const t of d.tracks) if (!t.locked) for (const c of t.clips) if (set.has(c.id)) recipe(c);
  });
}

/** Changes speed over the same source range, so duration changes; later clips move only if they'd overlap. */
export function setSpeed(p: Project, clipId: string, speed: number): Project {
  const f = findClip(p, clipId);
  if (!f || f.track.locked || !(speed >= 0.05 && speed <= 50) || speed === f.clip.speed) return p;
  const span = clipSourceSpanUs(f.clip, p.settings.fps);
  const duration = Math.max(1, Math.round(span / speed / framesToUs(1, p.settings.fps)));
  return editTrackAfter(p, clipId, (c) => {
    const k = duration / c.duration;
    for (const keys of Object.values(c.keyframes)) for (const key of keys ?? []) key.frame = Math.round(key.frame * k);
    c.speed = speed;
    c.duration = duration;
  });
}

export function editTrackAfter(p: Project, clipId: string, recipe: (c: Draft<Clip>) => void): Project {
  return produce(p, (d) => {
    const { track, index } = findClip(d as Project, clipId)!;
    const clips = track.clips as Draft<Clip>[];
    recipe(clips[index]!);
    for (let i = index + 1; i < clips.length; i++) {
      const min = clips[i - 1]!.start + clips[i - 1]!.duration;
      if (clips[i]!.start < min) clips[i]!.start = min;
    }
  });
}

/** Sets a value: updates/creates the keyframe at relFrame if the property is animated, else the static value. */
export function setAnimated(p: Project, ids: string[], prop: AnimatableProperty, value: number, absFrame: number): Project {
  return editClips(p, ids, (c) => {
    const keys = c.keyframes[prop];
    if (keys?.length) putKey(c, prop, Math.round(absFrame - c.start), value);
    else if (prop === 'volume') c.audio.volume = value;
    else c.transform[prop] = value;
  });
}

function putKey(c: Draft<Clip>, prop: AnimatableProperty, frame: number, value: number, easing?: Easing) {
  const keys = (c.keyframes[prop] ??= []);
  const at = keys.find((k) => k.frame === frame);
  if (at) {
    at.value = value;
    if (easing) at.easing = easing;
  } else {
    const before = keys.findLast((k) => k.frame < frame);
    keys.push({ frame, value, easing: easing ?? before?.easing ?? 'linear' });
    keys.sort((a, b) => a.frame - b.frame);
  }
}

/** Adds a keyframe holding the current value, or removes the one already there. */
export function toggleKeyframe(p: Project, clipId: string, prop: AnimatableProperty, absFrame: number): Project {
  const f = findClip(p, clipId);
  if (!f) return p;
  const rel = Math.min(f.clip.duration - 1, Math.max(0, Math.round(absFrame - f.clip.start)));
  const current = valueAt(f.clip, prop, rel);
  return editClips(p, [clipId], (c) => {
    const keys = c.keyframes[prop] ?? [];
    if (!keys.some((k) => k.frame === rel)) return putKey(c, prop, rel, current);
    const rest = keys.filter((k) => k.frame !== rel);
    if (rest.length) c.keyframes[prop] = rest;
    else {
      delete c.keyframes[prop];
      if (prop === 'volume') c.audio.volume = current; else c.transform[prop] = current;
    }
  });
}

export const setKeyframeEasing = (p: Project, clipId: string, prop: AnimatableProperty, relFrame: number, easing: Easing): Project =>
  editClips(p, [clipId], (c) => {
    const k = c.keyframes[prop]?.find((x) => x.frame === relFrame);
    if (k) k.easing = easing;
  });

export const moveKeyframe = (p: Project, clipId: string, prop: AnimatableProperty, from: number, to: number): Project =>
  editClips(p, [clipId], (c) => {
    const keys = c.keyframes[prop];
    const k = keys?.find((x) => x.frame === from);
    if (!keys || !k || keys.some((x) => x.frame === to)) return;
    k.frame = Math.min(c.duration - 1, Math.max(0, to));
    keys.sort((a, b) => a.frame - b.frame);
  });

/** Slides the source window under a fixed clip. */
export function slipClip(p: Project, clipId: string, deltaUs: number): Project {
  const f = findClip(p, clipId);
  if (!f) return p;
  const max = sourceDurationUs(p, f.clip) - clipSourceSpanUs(f.clip, p.settings.fps);
  if (!Number.isFinite(max) || max <= 0) return p;
  return editClips(p, [clipId], (c) => { c.sourceInUs = Math.round(Math.min(max, Math.max(0, c.sourceInUs + deltaUs))); });
}

export { baseValue };
