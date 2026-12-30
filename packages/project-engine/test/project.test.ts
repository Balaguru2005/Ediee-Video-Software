import { describe, expect, it, vi } from 'vitest';
import { createClip, createProject } from '@ove/shared-types';
import { Autosave, commit, createHistory, duplicateProject, parseProject, ProjectFormatError, redo, serializeProject, undo } from '../src';

describe('serialization', () => {
  it('round-trips', () => {
    const p = createProject('Demo');
    p.tracks[1]!.clips.push(createClip({ kind: 'text', start: 0, duration: 30 }));
    expect(parseProject(serializeProject(p))).toEqual(p);
  });
  it.each([['garbage', '{'], ['wrong type', '[]'], ['no version', '{}'], ['future', '{"schemaVersion":99}'], ['damaged', '{"schemaVersion":1}']])(
    'rejects %s', (_n, s) => expect(() => parseProject(s)).toThrow(ProjectFormatError));
  it('rejects overlapping clips and dangling media', () => {
    const p = createProject('x');
    p.tracks[1]!.clips.push(createClip({ kind: 'text', start: 0, duration: 30 }), createClip({ kind: 'text', start: 29, duration: 5 }));
    expect(() => parseProject(p)).toThrow(/overlap/);
    const q = createProject('x');
    q.tracks[0]!.clips.push(createClip({ kind: 'video', start: 0, duration: 30, mediaId: 'nope' }));
    expect(() => parseProject(q)).toThrow(/unknown media/);
  });
  it('opens projects saved before voice characters and key refinements existed', () => {
    const p = createProject('Old');
    p.tracks[1]!.clips.push(createClip({ kind: 'text', start: 0, duration: 30 }));
    const old = JSON.parse(serializeProject(p)), c = old.tracks[1].clips[0];
    for (const k of ['voice', 'drive', 'lofi', 'vinyl', 'loudness']) delete c.audio[k];
    delete c.motion; delete c.adjustment; delete c.warp; delete c.text.highlight; delete c.text.highlightColor;
    for (const k of ['shrink', 'clipLow', 'clipHigh']) delete c.chroma[k];
    expect(parseProject(old)).toEqual(p);
  });
  it('duplicates under a new id', () => {
    const p = createProject('A');
    const d = duplicateProject(p);
    expect(d.id).not.toBe(p.id);
    expect(d.name).toBe('A copy');
  });
});

describe('history', () => {
  it('undoes, redoes and drops the redo branch on a new edit', () => {
    let h = commit(commit(createHistory(0), 1, 'a'), 2, 'b');
    h = undo(h);
    expect(h.present).toBe(1);
    expect(redo(h).present).toBe(2);
    expect(commit(h, 9, 'c').future).toEqual([]);
  });
  it('merges one drag into one step, and ignores no-ops', () => {
    let h = createHistory(0);
    for (const v of [1, 2, 3]) h = commit(h, v, 'drag', 'k');
    expect(commit(h, 3, 'noop')).toBe(h);
    expect(undo(h).present).toBe(0);
  });
});

describe('autosave', () => {
  it('debounces, and saves changes that arrive mid-save', async () => {
    vi.useFakeTimers();
    const saved: number[] = [];
    const a = new Autosave<number>(async (v) => { saved.push(v); if (v === 2) a.schedule(3); }, () => {}, 100);
    a.schedule(1); a.schedule(2);
    await vi.advanceTimersByTimeAsync(150);
    expect(saved).toEqual([2, 3]);
    vi.useRealTimers();
  });
  it('keeps the change and retries after a failure', async () => {
    vi.useFakeTimers();
    let fail = true;
    const saved: number[] = [], status: string[] = [];
    const a = new Autosave<number>(async (v) => { if (fail) throw new Error('disk full'); saved.push(v); }, (s) => status.push(s), 10, 50);
    a.schedule(7);
    await vi.advanceTimersByTimeAsync(20);
    expect(status.at(-1)).toBe('error');
    fail = false;
    await vi.advanceTimersByTimeAsync(60);
    expect(saved).toEqual([7]);
    vi.useRealTimers();
  });
});
