import { expect, it } from 'vitest';
import { createClip, createMedia, createProject, type Project } from '@ove/shared-types';
import { parseProject } from '@ove/project-engine';
import * as T from '../src';

const setup = (): [Project, string] => {
  const p = createProject('c');
  p.media.m = { ...createMedia({ kind: 'video', name: 'm', locator: 'm' }), id: 'm', durationUs: 1e7, hasVideo: true, hasAudio: true };
  p.media.i = { ...createMedia({ kind: 'image', name: 'i', locator: 'i' }), id: 'i' };
  const c = createClip({ kind: 'video', start: 0, duration: 90, mediaId: 'm' });
  return [T.insertClip(p, c), c.id];
};
it('split then join restores the clip, forward and reversed', () => {
  for (const reversed of [false, true]) {
    const [base, id] = setup(); let p = base;
    p = T.editClips(p, [id], (c) => { c.reversed = reversed; });
    const s = T.splitAt(p, 40), j = T.joinClips(s, s.tracks[0]!.clips.map((c) => c.id));
    expect(j.tracks[0]!.clips).toHaveLength(1);
    expect(j.tracks[0]!.clips[0]).toMatchObject({ duration: 90, sourceInUs: 0 });
  }
});
it('detaches audio once and freezes frames', () => {
  const [p, id] = setup(), d = T.detachAudio(p, id);
  expect(d.tracks[2]!.clips[0]).toMatchObject({ kind: 'audio', duration: 90 });
  expect(T.detachAudio(d, id)).toBe(d);
  const f = parseProject(T.insertFreezeFrame(p, id, 30, 'i', 60));
  expect(f.tracks[0]!.clips.map((c) => [c.kind, c.start, c.duration])).toEqual([['video', 0, 30], ['image', 30, 60], ['video', 90, 60]]);
});
it('SRT round-trips and tolerates VTT, tags and overlaps', () => {
  const src = '1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Hello</i>\r\nworld\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,250\r\nBye\r\n';
  const cues = T.parseSrt(src);
  expect(cues).toEqual([{ startUs: 1.5e6, endUs: 3e6, text: 'Hello\nworld' }, { startUs: 6e7, endUs: 6.225e7, text: 'Bye' }]);
  expect(T.parseSrt(T.formatSrt(cues))).toEqual(cues);
  expect(T.parseSrt('WEBVTT\n\n00:01.000 --> 00:02.000\nHi')[0]).toMatchObject({ startUs: 1e6 });
  expect(() => T.parseSrt('nothing')).toThrow();
  const clips = T.cuesToClips([{ startUs: 0, endUs: 2e6, text: 'a' }, { startUs: 1e6, endUs: 3e6, text: 'b' }], { num: 30, den: 1 }, { width: 1920, height: 1080 });
  expect(clips.map((c) => [c.start, c.duration])).toEqual([[0, 30], [30, 60]]);
});
