import { expect, it, vi } from 'vitest';
import type { ByteSource, MediaAsset } from '@ove/shared-types';

/** A stand-in for the media library whose file fails when it is read after being closed, as the real one does. */
const lib = vi.hoisted(() => ({ closed: false, open: Promise.resolve(), read: Promise.resolve() }));
vi.mock('../src/input', () => ({
  readAll: async () => new Uint8Array(),
  openInput: () => ({ async getPrimaryVideoTrack() { await lib.open; return { getFirstTimestamp: async () => 0 }; }, dispose() { lib.closed = true; } }),
}));
vi.mock('mediabunny', () => ({
  VideoSampleSink: class {
    async *samples(t: number) {
      for (let i = 0; i < 3; i++) {
        await lib.read;
        if (lib.closed) throw new Error('Input has been disposed.');
        yield { timestamp: t + i, rotation: 0, flip: false, displayWidth: 2, displayHeight: 2, close() {}, toVideoFrame: () => ({ close() {} }) };
      }
    }
    async getSample() { return null; }
  },
}));
const { PictureStore } = await import('../src/pictures');
const asset = { id: 'a', kind: 'video', hasVideo: true, locator: 'x', proxyLocator: null } as unknown as MediaAsset;
const later = () => { let go = () => {}; const p = new Promise<void>((r) => { go = r; }); return { p, go }; };
const make = (cursors?: number) => { Object.assign(lib, { closed: false, open: Promise.resolve(), read: Promise.resolve() }); return new PictureStore(() => asset, async () => ({}) as ByteSource, () => false, cursors); };

it('closing while a file is still opening gives no picture instead of an error', async () => {
  const s = make(), gate = later();
  lib.open = gate.p;
  const frame = s.frame('a', 0, 'clip');
  await Promise.resolve();
  const closing = s.dispose();
  gate.go();
  await expect(frame).resolves.toBeNull();
  await closing;
  expect(lib.closed).toBe(true);
});
it('waits for readers that are still working, also those already replaced, before closing the file', async () => {
  const s = make(1), gate = later();
  await s.frame('a', 0, 'warm-up');
  lib.read = gate.p;
  const first = s.frame('a', 5e6, 'one'), second = s.frame('a', 5e6, 'two');
  await new Promise((r) => setTimeout(r));
  const closing = s.dispose();
  setTimeout(gate.go, 5);
  const r = await Promise.allSettled([first, second]);
  expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
  await closing;
});
