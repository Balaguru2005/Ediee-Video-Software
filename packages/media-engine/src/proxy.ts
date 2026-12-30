import { BufferTarget, Conversion, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import type { ByteSource } from '@ove/shared-types';
import { openInput } from './input';

/** Makes a small, seek-friendly, video-only copy for smooth preview. */
export async function createProxy(src: ByteSource, onProgress: (f: number) => void, signal: AbortSignal): Promise<Blob> {
  const input = openInput(src);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('This file has no video.');
    const w0 = await track.getDisplayWidth(), h0 = await track.getDisplayHeight(), k = Math.min(1, 540 / Math.min(w0, h0));
    const width = Math.max(2, Math.round((w0 * k) / 2) * 2), height = Math.max(2, Math.round((h0 * k) / 2) * 2);
    const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], { width, height });
    if (!codec) throw new Error('This device cannot create proxies.');
    const target = new BufferTarget(), webm = codec !== 'avc';
    const output = new Output({ format: webm ? new WebMOutputFormat() : new Mp4OutputFormat(), target });
    const conv = await Conversion.init({ input, output, video: { width, height, fit: 'fill', codec, bitrate: 2_500_000, keyFrameInterval: 0.5, forceTranscode: true }, audio: { discard: true }, showWarnings: false });
    if (!conv.isValid) throw new Error('This file cannot be converted to a proxy.');
    conv.onProgress = onProgress;
    signal.addEventListener('abort', () => void conv.cancel(), { once: true });
    await conv.execute();
    return new Blob([target.buffer!], { type: webm ? 'video/webm' : 'video/mp4' });
  } finally {
    input.dispose();
  }
}
