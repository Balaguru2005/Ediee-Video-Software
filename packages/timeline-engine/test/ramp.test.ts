import { describe, expect, it } from 'vitest';
import { clipEnd, clipSourceSpanUs, createClip, createMedia, createProject, defaultText, frameAtSource, sourceTimeUs, type Clip } from '@ove/shared-types';
import { parseProject, serializeProject } from '@ove/project-engine';
import { MOTIONS, motionAt } from '@ove/animation-engine';
import { cutToBeats, RAMPS, rampSpeed, splitAt, splitCaptions } from '../src';

const make = (reversed = false) => {
  const p = createProject('r');
  p.media.m = { ...createMedia({ kind: 'video', name: 'm', locator: 'm' }), id: 'm', durationUs: 1e7, hasVideo: true };
  p.tracks[0]!.clips.push(createClip({ kind: 'video', start: 10, duration: 150, mediaId: 'm', sourceInUs: 1e6, reversed }), createClip({ kind: 'video', start: 160, duration: 30, mediaId: 'm' }));
  return p;
};
describe.each(Object.keys(RAMPS).flatMap((k) => [[k, false], [k, true]] as const))('%s ramp (reversed: %s)', (name, reversed) => {
  const p = make(reversed), q = rampSpeed(p, p.tracks[0]!.clips[0]!.id, RAMPS[name]!), c = q.tracks[0]!.clips[0]!, fps = p.settings.fps;
  const times = (x: Clip) => Array.from({ length: x.duration }, (_, i) => sourceTimeUs(x, i, fps));
  it('covers the same footage in one clip, never turning back, with real speed changes', () => {
    expect(Math.abs(clipSourceSpanUs(c, fps) - 5e6)).toBeLessThan(3);
    const t = times(c), step = t.slice(1).map((v, i) => (reversed ? t[i]! - v : v - t[i]!));
    expect(Math.min(...step)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...step.slice(1, -2)) / Math.min(...step.slice(1, -2))).toBeGreaterThan(2);
    expect(Math.min(...t)).toBeGreaterThanOrEqual(1e6);
    expect(Math.max(...t)).toBeLessThanOrEqual(6e6);
    expect(q.tracks[0]!.clips[1]!.start).toBeGreaterThanOrEqual(clipEnd(c));
    parseProject(serializeProject(q));
  });
  it('shows the same frames after a split', () => {
    const cut = Math.floor(c.duration / 3), [a, b] = splitAt(q, c.start + cut, [c.id]).tracks[0]!.clips, before = times(c), after = [...times(a!), ...times(b!)];
    expect(after.length).toBe(before.length);
    // One frame of footage at most: a reversed clip steps back by its average speed.
    after.forEach((v, i) => expect(Math.abs(v - before[i]!)).toBeLessThan(reversed ? 100_000 : 12_000));
  });
});
it('finds the frame that shows a moment, with and without a ramp', () => {
  const p = make(), id = p.tracks[0]!.clips[0]!.id;
  for (const q of [p, rampSpeed(p, id, RAMPS['Slow middle']!)]) { const c = q.tracks[0]!.clips[0]!; for (const f of [0, 20, 77]) expect(frameAtSource(c, sourceTimeUs(c, f, p.settings.fps), p.settings.fps)).toBeCloseTo(f, 1); }
});
it('leaves clips too short to ramp alone', () => {
  const p = make(); p.tracks[0]!.clips[0]!.duration = 2;
  expect(rampSpeed(p, p.tracks[0]!.clips[0]!.id, RAMPS['Speed up']!)).toBe(p);
});
it('loop motions move, and none does not', () => {
  for (const [type] of MOTIONS) {
    const s = Array.from({ length: 40 }, (_, i) => JSON.stringify(motionAt({ type, speed: 1, amount: 0.5 }, i / 10)));
    expect(new Set(s).size > 1).toBe(type !== 'none');
  }
});
it('shortens captions without losing words or time', () => {
  const p = createProject('c'), text = 'one two three four five six seven eight nine';
  p.tracks[1]!.clips.push(createClip({ kind: 'text', start: 5, duration: 90, text: defaultText(text) }), createClip({ kind: 'text', start: 95, duration: 2, text: defaultText(text) }));
  const c = splitCaptions(p, p.tracks[1]!.id).tracks[1]!.clips;
  expect(c.length).toBe(5);
  expect(c.slice(0, 3).map((x) => x.text!.content).join(' ')).toBe(text);
  c.forEach((x, i) => { if (i) expect(x.start).toBe(clipEnd(c[i - 1]!)); });
  expect([c[0]!.start, clipEnd(c[2]!), clipEnd(c[4]!)]).toEqual([5, 95, 97]);
});
it('lands cuts on beats, copes with short footage, and refuses blocked tracks', () => {
  const p = make(), t = p.tracks[0]!, beats = Array.from({ length: 40 }, (_, i) => 8 + i * 15);
  t.clips = [createClip({ kind: 'video', start: 0, duration: 100, mediaId: 'm' }), createClip({ kind: 'video', start: 100, duration: 10, mediaId: 'm', sourceInUs: 9.8e6 - 1e5 }), createClip({ kind: 'video', start: 120, duration: 90, mediaId: 'm', reversed: true, sourceInUs: 1e6 })];
  const ids = t.clips.map((c) => c.id), c = cutToBeats(p, ids, beats, 2)!.tracks[0]!.clips;
  expect([c[0]!.start, c[0]!.duration]).toEqual([8, 30]);
  expect(clipEnd(c[1]!)).toBe(c[2]!.start);
  expect(c[1]!.duration).toBeLessThan(15);
  expect((clipEnd(c[2]!) - 8) % 30).toBe(0);
  expect(c[2]!.sourceInUs + clipSourceSpanUs(c[2]!, p.settings.fps)).toBe(4e6);
  expect(cutToBeats(p, ids.slice(0, 1), beats.map((b) => b + 95), 1)).toBeNull();
});
