import { ALL_FORMATS, CustomSource, Input } from 'mediabunny';
import type { ByteSource } from '@ove/shared-types';

export const openInput = (src: ByteSource): Input =>
  new Input({ formats: ALL_FORMATS, source: new CustomSource({ getSize: () => src.size, read: (a, b) => src.read(a, b), prefetchProfile: 'fileSystem', maxCacheSize: 32 * 2 ** 20 }) });

export const blobSource = (b: Blob): ByteSource => ({ size: b.size, read: async (s, e) => new Uint8Array(await b.slice(s, e).arrayBuffer()) });

export async function readAll(src: ByteSource, limit = 512 * 2 ** 20): Promise<Uint8Array<ArrayBuffer>> {
  if (src.size > limit) throw new Error('This file is too large to load at once.');
  return new Uint8Array(await src.read(0, src.size));
}
