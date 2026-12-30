import { warpAt } from '@ove/shared-types';
import { applyCharacter, type Character } from './character';
import { detectBeats, findOffset, pitchShift, reduceNoise, timeStretch } from './dsp';

export interface ProcessOptions { speed: number; reversed: boolean; pitch: number; noise: number; character?: Character; warp?: number[] | null }
export const ops = {
  process(ch: Float32Array[], rate: number, o: ProcessOptions) {
    let c = o.noise > 0 ? reduceNoise(ch, o.noise) : ch;
    if (o.reversed) c = c.map((x) => x.slice().reverse());
    if (o.speed !== 1 || o.warp) c = timeStretch(c, 1 / o.speed, rate, o.warp ? (x) => warpAt(o.warp!, x) : undefined);
    c = pitchShift(c, o.pitch, rate);
    return o.character ? applyCharacter(c, rate, o.character) : c;
  },
  beats: (x: Float32Array, rate: number) => detectBeats(x, rate),
  offset: (a: Float32Array, b: Float32Array, rate: number) => findOffset(a, b, rate),
};
export type Ops = typeof ops;
