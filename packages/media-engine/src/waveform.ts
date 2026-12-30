import { AudioBufferSink } from 'mediabunny';
import type { ByteSource } from '@ove/shared-types';
import { openInput } from './input';

export const PEAKS_PER_SECOND = 50;

/** Accumulates max-abs peaks at a fixed rate, independent of decoder chunk sizes. */
export class PeakBuilder {
  readonly peaks: number[] = [];
  add(channels: Float32Array[], sampleRate: number, startSec: number) {
    const n = channels[0]?.length ?? 0;
    for (let i = 0; i < n; i++) {
      const b = Math.floor((startSec + i / sampleRate) * PEAKS_PER_SECOND);
      if (b < 0) continue;
      while (this.peaks.length <= b) this.peaks.push(0);
      for (const c of channels) { const v = Math.abs(c[i]!); if (v > this.peaks[b]!) this.peaks[b] = Math.min(1, v); }
    }
  }
}

/** Streams the audio, so long files never sit in memory. */
export async function computePeaks(src: ByteSource): Promise<Float32Array> {
  const input = openInput(src);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) return new Float32Array();
    const pb = new PeakBuilder();
    for await (const w of new AudioBufferSink(track).buffers())
      pb.add(Array.from({ length: w.buffer.numberOfChannels }, (_, i) => w.buffer.getChannelData(i)), w.buffer.sampleRate, w.timestamp);
    return Float32Array.from(pb.peaks);
  } finally {
    input.dispose();
  }
}
