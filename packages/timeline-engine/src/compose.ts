import { produce } from 'immer';
import { clipEnd, clipSourceSpanUs, createClip, createTrack, newId, type Clip, type Project } from '@ove/shared-types';
import { insertClip, splitAt } from './ops';
import { findClip } from './query';

/** Moves a video's sound to its own clip on an audio track, grouped with the picture. */
export function detachAudio(p: Project, clipId: string): Project {
  const f = findClip(p, clipId);
  if (!f || f.track.locked || f.clip.kind !== 'video' || f.clip.audio.muted || !p.media[f.clip.mediaId!]?.hasAudio) return p;
  const groupId = f.clip.groupId ?? newId(), sound: Clip = { ...structuredClone(f.clip), id: newId(), kind: 'audio', groupId, effects: [], transitionIn: null, transitionOut: null };
  const q = produce(p, (d) => { const c = findClip(d as Project, clipId)!.clip; c.audio.muted = true; c.groupId = groupId; });
  return insertClip(q, sound);
}

/** Rejoins neighbouring clips that are still continuous in the source, e.g. after an unwanted split. */
export function joinClips(p: Project, ids: string[]): Project {
  const set = new Set(ids);
  return produce(p, (d) => {
    for (const t of d.tracks) for (let i = 1; !t.locked && i < t.clips.length; ) {
      const a = t.clips[i - 1]!, b = t.clips[i]!;
      const span = (c: Clip) => clipSourceSpanUs(c, p.settings.fps);
      const seam = a.reversed ? b.sourceInUs + span(b as Clip) - a.sourceInUs : a.sourceInUs + span(a as Clip) - b.sourceInUs;
      const continuous = a.kind === 'image' || a.kind === 'text' ? JSON.stringify(a.text) === JSON.stringify(b.text) : Math.abs(seam) < 1000;
      if (set.has(a.id) && set.has(b.id) && clipEnd(a) === b.start && a.mediaId === b.mediaId && a.speed === b.speed && !a.warp && !b.warp && a.reversed === b.reversed && continuous) {
        if (a.reversed) a.sourceInUs = b.sourceInUs;
        a.duration += b.duration;
        a.audio.fadeOut = b.audio.fadeOut;
        a.transitionOut = b.transitionOut;
        t.clips.splice(i, 1);
      } else i++;
    }
  });
}

/** Cuts at the playhead and holds a still image, pushing later clips along. */
export function insertFreezeFrame(p: Project, clipId: string, frame: number, imageMediaId: string, duration: number): Project {
  const f = findClip(p, clipId);
  if (!f || f.track.locked || frame < f.clip.start || frame >= clipEnd(f.clip)) return p;
  const q = splitAt(p, frame, [clipId]);
  return produce(q, (d) => {
    const t = d.tracks.find((x) => x.id === f.track.id)!;
    for (const c of t.clips) if (c.start >= frame) c.start += duration;
    t.clips.push(createClip({ ...structuredClone(f.clip), id: newId(), kind: 'image', name: 'Freeze frame', mediaId: imageMediaId, start: frame, duration, sourceInUs: 0, speed: 1, reversed: false, warp: null, groupId: null, keyframes: {}, stabilization: null, matteMediaId: null, matteEnabled: false, transitionIn: null, transitionOut: null }));
    t.clips.sort((a, b) => a.start - b.start);
  });
}

/** Adds clips on a new track, e.g. imported subtitles. */
export const addTrackWithClips = (p: Project, kind: 'text' | 'video' | 'audio', name: string, clips: Clip[]): Project =>
  produce(p, (d) => { d.tracks.push({ ...createTrack(kind, name), clips }); });
