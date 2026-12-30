import { beforeEach, describe, expect, it } from 'vitest';
import { clipEnd, createClip, createMedia, createProject, sourceTimeUs, type Clip, type Project } from '@ove/shared-types';
import { valueAt } from '@ove/animation-engine';
import { parseProject } from '@ove/project-engine';
import * as T from '../src';

let p: Project;
const S = 1_000_000;
const add = (start: number, duration: number, extra: Partial<Clip> = {}) => {
  const c = createClip({ kind: 'video', start, duration, mediaId: 'm', ...extra });
  p = T.insertClip(p, c, p.tracks[0]!.id);
  return c.id;
};
const get = (id: string) => T.findClip(p, id)!.clip;
const layout = (i = 0) => p.tracks[i]!.clips.map((c) => [c.start, c.duration]);

beforeEach(() => {
  p = createProject('t');
  p.media.m = { ...createMedia({ kind: 'video', name: 'm', locator: 'm' }), id: 'm', durationUs: 10 * S, hasVideo: true };
});

describe('insert / move', () => {
  it('finds the nearest free position rather than overlapping', () => {
    add(0, 30); add(10, 30);
    expect(layout()).toEqual([[0, 30], [30, 30]]);
  });
  it('rejects collisions with the same reference and clamps at zero', () => {
    const a = add(10, 30), b = add(50, 30);
    expect(T.moveClips(p, [b], -20)).toBe(p);
    p = T.moveClips(p, [a], -99);
    expect(get(a).start).toBe(0);
  });
  it('moves across tracks and refuses incompatible or locked ones', () => {
    const a = add(0, 30);
    const r = T.addTrack(p, 'video'); p = r.project;
    p = T.moveClips(p, [a], 5, { clipId: a, trackId: r.trackId });
    expect(T.findClip(p, a)!.track.id).toBe(r.trackId);
    const audio = p.tracks.find((t) => t.kind === 'audio')!;
    expect(T.moveClips(p, [a], 0, { clipId: a, trackId: audio.id })).toBe(p);
    p = T.updateTrack(p, r.trackId, { locked: true });
    expect(T.moveClips(p, [a], 5)).toBe(p);
  });
  it('moves groups together', () => {
    const a = add(0, 10), b = add(20, 10);
    p = T.moveClips(T.groupClips(p, [a, b]), [a], 7);
    expect(layout()).toEqual([[7, 10], [27, 10]]);
  });
});

describe('trim', () => {
  it('cannot extend past the source or neighbours', () => {
    const a = add(10, 60, { sourceInUs: S });
    p = T.trimClip(p, a, 'end', 9999);
    expect(get(a).duration).toBe(270);
    p = T.trimClip(p, a, 'start', -9999);
    expect(get(a)).toMatchObject({ start: 0, sourceInUs: Math.round(S - 10 * (S / 30)) + 0 });
  });
  it('keeps the picture anchored when trimming the start, forward and reversed', () => {
    for (const reversed of [false, true]) {
      const a = add(400, 60, { sourceInUs: 2 * S, reversed });
      const before = sourceTimeUs(get(a), 20, p.settings.fps);
      p = T.trimClip(p, a, 'start', 10);
      expect(Math.abs(sourceTimeUs(get(a), 10, p.settings.fps) - before)).toBeLessThan(50);
      p = T.deleteClips(p, [a]);
    }
  });
  it('ripples', () => {
    const a = add(0, 60); add(60, 30);
    p = T.trimClip(p, a, 'end', -20, true);
    expect(layout()).toEqual([[0, 40], [40, 30]]);
    p = T.trimClip(p, a, 'start', 10, true);
    expect(layout()).toEqual([[0, 30], [30, 30]]);
  });
});

describe('split', () => {
  it.each([[1, false], [2.5, false], [0.5, true]])('is seamless at speed %s reversed %s', (speed, reversed) => {
    const a = add(0, 90, { speed, reversed });
    const whole = get(a);
    p = T.splitAt(p, 37);
    const [l, r] = p.tracks[0]!.clips as [Clip, Clip];
    expect([l.duration, r.start, r.duration]).toEqual([37, 37, 53]);
    for (const f of [0, 36]) expect(Math.abs(sourceTimeUs(l, f, p.settings.fps) - sourceTimeUs(whole, f, p.settings.fps))).toBeLessThan(50);
    for (const f of [37, 89]) expect(Math.abs(sourceTimeUs(r, f - 37, p.settings.fps) - sourceTimeUs(whole, f, p.settings.fps))).toBeLessThan(50);
  });
  it('preserves eased animation exactly', () => {
    const a = add(0, 60, { keyframes: { x: [{ frame: 0, value: 0, easing: { bezier: [0.42, 0, 0.58, 1] } }, { frame: 59, value: 100, easing: 'linear' }] } });
    const whole = get(a);
    p = T.splitAt(p, 25, [a]);
    const r = p.tracks[0]!.clips[1]!;
    for (const f of [25, 40, 59]) expect(valueAt(r, 'x', f - 25)).toBeCloseTo(valueAt(whole, 'x', f), 9);
  });
  it('does nothing on a boundary', () => { add(0, 30); expect(T.splitAt(p, 30)).toBe(p); expect(T.splitAt(p, 0)).toBe(p); });
});

describe('other edits', () => {
  it('ripple delete closes gaps; plain delete leaves them', () => {
    const a = add(0, 10); add(10, 10); add(30, 10);
    expect(T.deleteClips(p, [a]).tracks[0]!.clips.map((c) => c.start)).toEqual([10, 30]);
    expect(T.deleteClips(p, [a], true).tracks[0]!.clips.map((c) => c.start)).toEqual([0, 20]);
  });
  it('speed keeps the source span and pushes later clips', () => {
    const a = add(0, 60), b = add(60, 30);
    p = T.setSpeed(p, a, 0.5);
    expect([get(a).duration, get(b).start]).toEqual([120, 120]);
    p = T.setSpeed(p, a, 2);
    expect(get(a).duration).toBe(30);
  });
  it('duplicate and paste get fresh ids and groups', () => {
    const a = add(0, 10), b = add(10, 10);
    p = T.groupClips(p, [a, b]);
    const r = T.duplicateClips(p, [a]); p = r.project;
    expect(layout()).toEqual([[0, 10], [10, 10], [20, 10], [30, 10]]);
    expect(get(r.ids[0]!).groupId).not.toBe(get(a).groupId);
  });
  it('keyframe toggle, animated set, removal restores static value', () => {
    const a = add(0, 60);
    p = T.toggleKeyframe(p, a, 'opacity', 0);
    p = T.setAnimated(p, [a], 'opacity', 0.5, 30);
    expect(get(a).keyframes.opacity).toHaveLength(2);
    p = T.toggleKeyframe(p, a, 'opacity', 0);
    p = T.toggleKeyframe(p, a, 'opacity', 30);
    expect(get(a).keyframes.opacity).toBeUndefined();
    expect(get(a).transform.opacity).toBe(0.5);
  });
  it('snaps to the closest edge within range', () => {
    expect(T.snapDelta([10, 20], 7, [0, 30], 5)).toEqual({ delta: 10, at: 30 });
    expect(T.snapDelta([10], 7, [30], 5)).toEqual({ delta: 7, at: null });
  });
});

it('random edit sequences always leave a valid project', () => {
  let seed = 42;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 6; i++) add(i * 40, 30);
  for (let i = 0; i < 800; i++) {
    const all = p.tracks.flatMap((t) => t.clips);
    if (!all.length) { add(0, 30); continue; }
    const c = all[rnd(all.length)]!;
    switch (rnd(8)) {
      case 0: p = T.moveClips(p, [c.id], rnd(100) - 50); break;
      case 1: p = T.trimClip(p, c.id, rnd(2) ? 'start' : 'end', rnd(40) - 20, !!rnd(2)); break;
      case 2: p = T.splitAt(p, rnd(300)); break;
      case 3: if (all.length > 4) p = T.deleteClips(p, [c.id], !!rnd(2)); break;
      case 4: p = T.setSpeed(p, c.id, 0.5 + rnd(4) / 2); break;
      case 5: if (all.length < 20) p = T.duplicateClips(p, [c.id]).project; break;
      case 6: p = T.editClips(p, [c.id], (d) => { d.reversed = !d.reversed; }); break;
      case 7: p = T.slipClip(p, c.id, rnd(S) - S / 2); break;
    }
    parseProject(p);
    for (const t of p.tracks) t.clips.forEach((x, j) => j && expect(clipEnd(t.clips[j - 1]!)).toBeLessThanOrEqual(x.start));
  }
});
