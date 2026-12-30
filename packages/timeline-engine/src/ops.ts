import { produce, type Draft } from 'immer';
import { clipEnd, clipSourceSpanUs, createTrack, framesToUs, newId, warpAt, type Clip, type KeyframeMap, type Marker, type Project, type Track } from '@ove/shared-types';
import { acceptsKind, expandGroups, findClip, handles, isFree, nearestFree } from './query';

/*
 * Every operation is a pure (Project, args) => Project. Invalid or no-op edits
 * return the same reference, which callers use to skip creating an undo step.
 */
const sortTrack = (t: Draft<Track>) => t.clips.sort((a, b) => a.start - b.start);

const shiftKeys = (map: Draft<KeyframeMap>, by: number) => {
  for (const keys of Object.values(map)) for (const k of keys ?? []) k.frame += by;
};

export function addTrack(p: Project, kind: Track['kind'], index?: number): { project: Project; trackId: string } {
  const n = p.tracks.filter((t) => t.kind === kind).length + 1;
  const track = createTrack(kind, `${kind[0]!.toUpperCase()}${kind.slice(1)} ${n}`);
  // Text goes on top, video above other video, audio at the end.
  const at = index ?? (kind === 'video' ? p.tracks.findLastIndex((t) => t.kind === 'video') + 1 : p.tracks.length);
  return { project: produce(p, (d) => void d.tracks.splice(at, 0, track)), trackId: track.id };
}

export const removeTrack = (p: Project, trackId: string): Project =>
  produce(p, (d) => {
    const i = d.tracks.findIndex((t) => t.id === trackId);
    if (i >= 0 && !d.tracks[i]!.locked) d.tracks.splice(i, 1);
  });

export const updateTrack = (p: Project, trackId: string, patch: Partial<Omit<Track, 'id' | 'kind' | 'clips'>>): Project =>
  produce(p, (d) => {
    const t = d.tracks.find((x) => x.id === trackId);
    if (t) Object.assign(t, patch);
  });

export const moveTrack = (p: Project, trackId: string, delta: number): Project =>
  produce(p, (d) => {
    const i = d.tracks.findIndex((t) => t.id === trackId);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= d.tracks.length) return;
    const [t] = d.tracks.splice(i, 1);
    d.tracks.splice(j, 0, t!);
  });

/** Places a clip at the nearest free spot; adds a track if `trackId` cannot hold it. */
export function insertClip(p: Project, clip: Clip, trackId?: string): Project {
  const usable = (t: Track) => !t.locked && acceptsKind(t, clip.kind);
  let track = p.tracks.find((t) => t.id === trackId && usable(t));
  if (!track) {
    const all = p.tracks.filter(usable);
    track = all.find((t) => isFree(t, clip.start, clip.duration)) ?? (trackId ? undefined : all[0]);
  }
  let proj = p;
  if (!track) {
    const r = addTrack(p, clip.kind === 'audio' ? 'audio' : clip.kind === 'text' ? 'text' : 'video');
    proj = r.project;
    track = proj.tracks.find((t) => t.id === r.trackId)!;
  }
  const tid = track.id;
  const start = nearestFree(track, clip.start, clip.duration);
  return produce(proj, (d) => {
    const t = d.tracks.find((x) => x.id === tid)!;
    t.clips.push({ ...clip, start });
    sortTrack(t);
  });
}

/** Removes clips (with their groups). With `ripple`, later clips on each track close the gap. */
export function deleteClips(p: Project, ids: string[], ripple = false): Project {
  const set = new Set(expandGroups(p, ids));
  return produce(p, (d) => {
    for (const t of d.tracks) {
      if (t.locked || !t.clips.some((c) => set.has(c.id))) continue;
      let shift = 0;
      const kept: Draft<Clip>[] = [];
      for (const c of t.clips) {
        if (set.has(c.id)) { shift += c.duration; continue; }
        if (ripple) c.start -= shift;
        kept.push(c);
      }
      t.clips = kept;
    }
  });
}

/**
 * Moves clips by a frame delta, optionally shifting them across tracks of the
 * same kind. The whole move is rejected if any clip would collide.
 */
export function moveClips(p: Project, ids: string[], delta: number, target?: { clipId: string; trackId: string }): Project {
  const set = new Set(expandGroups(p, ids));
  const moving = [...set].flatMap((id) => findClip(p, id) ?? []);
  if (!moving.length || moving.some((m) => m.track.locked)) return p;
  const dx = Math.max(delta, -Math.min(...moving.map((m) => m.clip.start)));
  const dest = new Map(moving.map((m) => [m.clip.id, m.track.id]));
  if (target) {
    const lead = moving.find((m) => m.clip.id === target.clipId);
    const to = p.tracks.find((t) => t.id === target.trackId);
    if (!lead || !to || to.locked || !acceptsKind(to, lead.clip.kind)) return p;
    if (to.id !== lead.track.id) {
      const peers = p.tracks.filter((t) => t.kind === lead.track.kind);
      const shift = peers.indexOf(to) - peers.indexOf(lead.track);
      for (const m of moving) {
        if (m.track.kind !== lead.track.kind) continue;
        const t = peers[peers.indexOf(m.track) + shift];
        if (!t || t.locked) return p;
        dest.set(m.clip.id, t.id);
      }
    }
  }
  if (dx === 0 && moving.every((m) => dest.get(m.clip.id) === m.track.id)) return p;
  for (const m of moving) {
    const t = p.tracks.find((x) => x.id === dest.get(m.clip.id))!;
    if (!isFree(t, m.clip.start + dx, m.clip.duration, set)) return p;
  }
  return produce(p, (d) => {
    for (const t of d.tracks) t.clips = t.clips.filter((c) => !set.has(c.id));
    for (const m of moving) d.tracks.find((t) => t.id === dest.get(m.clip.id))!.clips.push({ ...m.clip, start: m.clip.start + dx });
    d.tracks.forEach(sortTrack);
  });
}

/** Changes one edge by `delta` frames, limited by neighbours and available source. */
export function trimClip(p: Project, clipId: string, edge: 'start' | 'end', delta: number, ripple = false): Project {
  const f = findClip(p, clipId);
  if (!f || f.track.locked) return p;
  const { clip, track, index } = f;
  const h = handles(p, clip);
  const prev = track.clips[index - 1], next = track.clips[index + 1];
  let dd = Math.trunc(delta);
  if (edge === 'start') {
    const room = ripple ? Infinity : clip.start - (prev ? clipEnd(prev) : 0);
    dd = Math.min(clip.duration - 1, Math.max(dd, -h.head, -room));
  } else {
    const room = ripple || !next ? Infinity : next.start - clipEnd(clip);
    dd = Math.max(1 - clip.duration, Math.min(dd, h.tail, room));
  }
  if (dd === 0) return p;
  return produce(p, (d) => {
    const { track: t, clip: c } = findClip(d as Project, clipId)! as { track: Draft<Track>; clip: Draft<Clip> };
    const us = Math.round(framesToUs(dd, p.settings.fps) * c.speed);
    if (edge === 'start') {
      if (!c.reversed) c.sourceInUs = Math.max(0, c.sourceInUs + us);
      c.duration -= dd;
      shiftKeys(c.keyframes, -dd);
      if (!ripple) c.start += dd;
      else for (const o of t.clips) if (o.start > c.start) o.start -= dd;
    } else {
      if (c.reversed) c.sourceInUs = Math.max(0, c.sourceInUs - us);
      const oldEnd = clipEnd(c);
      c.duration += dd;
      if (ripple) for (const o of t.clips) if (o.id !== c.id && o.start >= oldEnd) o.start += dd;
    }
  });
}

/** Splits at an absolute frame. Without ids, splits every unlocked clip under the playhead. */
export function splitAt(p: Project, frame: number, ids?: string[]): Project {
  const only = ids?.length ? new Set(expandGroups(p, ids)) : null;
  const regroup = new Map<string, string>();
  return produce(p, (d) => {
    for (const t of d.tracks) {
      if (t.locked) continue;
      const i = t.clips.findIndex((c) => c.start < frame && clipEnd(c) > frame && (!only || only.has(c.id)));
      if (i < 0) continue;
      const a = t.clips[i]!;
      const orig = p.tracks.find((x) => x.id === t.id)!.clips[i]!;
      const b: Draft<Clip> = structuredClone(orig);
      const cut = frame - a.start;
      const total = clipSourceSpanUs(orig, p.settings.fps);
      a.duration = cut;
      b.id = newId();
      b.start = frame;
      b.duration = orig.duration - cut;
      if (orig.warp) {
        // Each half keeps its own part of the curve and gets its own average speed.
        const x = cut / orig.duration, w = warpAt(orig.warp, x), n = 64, us = (f: number) => framesToUs(f, p.settings.fps);
        const part = (from: number, to: number, w0: number, w1: number) => Array.from({ length: n + 1 }, (_, j) => Math.min(1, Math.max(0, (warpAt(orig.warp, from + ((to - from) * j) / n) - w0) / (w1 - w0))));
        a.warp = part(0, x, 0, w); a.speed = (total * w) / us(a.duration);
        b.warp = part(x, 1, w, 1); b.speed = (total * (1 - w)) / us(b.duration);
      }
      if (orig.reversed) a.sourceInUs = orig.sourceInUs + total - clipSourceSpanUs(a, p.settings.fps);
      else b.sourceInUs = orig.sourceInUs + clipSourceSpanUs(a, p.settings.fps);
      // Out-of-range keyframes are kept so eased curves stay exact across the cut.
      shiftKeys(b.keyframes, -cut);
      a.audio.fadeOut = 0;
      b.audio.fadeIn = 0;
      a.transitionOut = null;
      b.transitionIn = null;
      if (orig.groupId) {
        if (!regroup.has(orig.groupId)) regroup.set(orig.groupId, newId());
        b.groupId = regroup.get(orig.groupId)!;
      }
      t.clips.splice(i + 1, 0, b);
    }
  });
}

/** Clones clips so the earliest lands at `at`, using free space on compatible tracks. */
export function pasteClips(p: Project, clips: readonly { clip: Clip; trackId: string }[], at: number): { project: Project; ids: string[] } {
  if (!clips.length) return { project: p, ids: [] };
  const base = Math.min(...clips.map((c) => c.clip.start));
  const groups = new Map<string, string>();
  const ids: string[] = [];
  let project = p;
  for (const { clip, trackId } of clips) {
    if (clip.mediaId && !p.media[clip.mediaId]) continue;
    const copy = structuredClone(clip);
    copy.id = newId();
    copy.start = at + clip.start - base;
    if (copy.groupId) {
      if (!groups.has(copy.groupId)) groups.set(copy.groupId, newId());
      copy.groupId = groups.get(copy.groupId)!;
    }
    const t = project.tracks.find((x) => x.id === trackId);
    project = insertClip(project, copy, t && isFree(t, copy.start, copy.duration) ? trackId : undefined);
    ids.push(copy.id);
  }
  return { project, ids };
}

export function duplicateClips(p: Project, ids: string[]): { project: Project; ids: string[] } {
  const found = expandGroups(p, ids).flatMap((id) => findClip(p, id) ?? []);
  if (!found.length) return { project: p, ids: [] };
  return pasteClips(p, found.map((f) => ({ clip: f.clip, trackId: f.track.id })), Math.max(...found.map((f) => clipEnd(f.clip))));
}

export const groupClips = (p: Project, ids: string[]): Project => {
  const set = new Set(expandGroups(p, ids));
  if (set.size < 2) return p;
  const g = newId();
  return produce(p, (d) => { for (const t of d.tracks) for (const c of t.clips) if (set.has(c.id)) c.groupId = g; });
};

export const ungroupClips = (p: Project, ids: string[]): Project => {
  const set = new Set(expandGroups(p, ids));
  return produce(p, (d) => { for (const t of d.tracks) for (const c of t.clips) if (set.has(c.id)) c.groupId = null; });
};

export const addMarker = (p: Project, marker: Marker): Project =>
  produce(p, (d) => { d.markers.push(marker); d.markers.sort((a, b) => a.frame - b.frame); });
export const removeMarker = (p: Project, id: string): Project =>
  produce(p, (d) => { d.markers = d.markers.filter((m) => m.id !== id); });
