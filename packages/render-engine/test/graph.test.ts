import { beforeEach, describe, expect, it } from 'vitest';
import { createClip, createMedia, createProject, defaultTransition, type Project } from '@ove/shared-types';
import { buildFrameGraph, wordAt } from '../src/frame-graph';
import { frameSchedule, outputSize } from '../src/export';
import { wrapText } from '../src/text';

let p: Project;
beforeEach(() => {
  p = createProject('g');
  p.media.m = { ...createMedia({ kind: 'video', name: 'm', locator: 'm' }), id: 'm', durationUs: 1e7, width: 1080, height: 1920, hasVideo: true };
  p.tracks[0]!.clips.push(createClip({ kind: 'video', start: 0, duration: 60, mediaId: 'm' }), createClip({ kind: 'video', start: 60, duration: 60, mediaId: 'm', sourceInUs: 2e6 }));
});

describe('frame graph', () => {
  it('fits, hides and leaves gaps empty', () => {
    const [n] = buildFrameGraph(p, 10);
    expect(n).toMatchObject({ kind: 'clip', layer: { width: 607.5, height: 1080, sourceUs: 333333 } });
    p.tracks[0]!.clips[0]!.transform.fit = 'cover';
    expect(buildFrameGraph(p, 10)[0]).toMatchObject({ layer: { width: 1920 } });
    expect(buildFrameGraph(p, 500)).toEqual([]);
    p.tracks[0]!.hidden = true;
    expect(buildFrameGraph(p, 10)).toEqual([]);
  });
  it('mixes both clips in a transition and clamps media time', () => {
    p.tracks[0]!.clips[1]!.transitionIn = { ...defaultTransition('dissolve', 20), easing: 'linear' };
    const [n] = buildFrameGraph(p, 55);
    expect(n).toMatchObject({ kind: 'transition', progress: 0.275, from: { sourceUs: 1833333 }, to: { sourceUs: 1833333 } });
    expect(buildFrameGraph(p, 49)[0]!.kind).toBe('clip');
    expect(buildFrameGraph(p, 70)[0]!.kind).toBe('clip');
  });
});
it('export sizes and frame-rate conversion', () => {
  expect(outputSize(p, 720)).toEqual({ width: 1280, height: 720 });
  Object.assign(p.settings, { width: 1080, height: 1920 });
  expect(outputSize(p, 720)).toEqual({ width: 720, height: 1280 });
  const s = frameSchedule(p, { num: 60, den: 1 }, [30, 60]);
  expect([s.count, s.at(0), s.at(1), s.at(2), s.at(59)]).toEqual([60, 30, 30, 31, 59]);
});
it('wraps words, long tokens and newlines', () => {
  expect(wrapText('aa bb cc\nd', 5, (t) => t.length)).toEqual(['aa bb', 'cc', 'd']);
  expect(wrapText('abcdefgh', 3, (t) => t.length)).toEqual(['abc', 'def', 'gh']);
});

it('moves through every word of a caption in order', () => {
  const seen = Array.from({ length: 50 }, (_, i) => wordAt('a considerably longer one', (i + 0.5) / 50));
  expect([...new Set(seen)]).toEqual([0, 1, 2, 3]);
  expect(seen.filter((x) => x === 1).length).toBeGreaterThan(seen.filter((x) => x === 0).length * 2);
});
