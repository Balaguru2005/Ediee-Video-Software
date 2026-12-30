import type { Project } from '@ove/shared-types';
import type { AudioMixer } from './mixer';

const CHUNK = 1, AHEAD = 2;

/** Plays the mix and owns the playback clock; video follows it, so picture and sound cannot drift. */
export class AudioPlayer {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private run = 0;
  private base = 0;
  private origin = 0;
  private playing = false;
  onError: (e: unknown) => void = () => {};
  constructor(private readonly mixer: AudioMixer, private readonly getProject: () => Project) {}

  get time(): number {
    if (!this.playing || !this.ctx) return this.origin;
    return this.origin + Math.max(0, this.ctx.currentTime - this.base - (this.ctx.outputLatency || 0));
  }

  async play(fromSec: number, volume = 1) {
    this.stop();
    const id = ++this.run;
    if (this.ctx && this.ctx.sampleRate !== this.getProject().settings.sampleRate) { void this.ctx.close(); this.ctx = null; }
    this.ctx ??= new AudioContext({ sampleRate: this.getProject().settings.sampleRate, latencyHint: 'playback' });
    const ctx = this.ctx;
    await ctx.resume();
    // The first chunk is ready before the clock starts, so playback begins in sync.
    const first = await this.mixer.render(this.getProject(), fromSec, CHUNK);
    if (id !== this.run) return;
    this.out = new GainNode(ctx, { gain: volume });
    this.out.connect(ctx.destination);
    this.origin = fromSec;
    this.base = ctx.currentTime + 0.05;
    this.playing = true;
    this.schedule(first, 0);
    void this.pump(id, fromSec);
  }

  private schedule(buffer: AudioBuffer, at: number) {
    const n = new AudioBufferSourceNode(this.ctx!, { buffer }), when = this.base + at, late = this.ctx!.currentTime - when;
    n.connect(this.out!);
    if (late < buffer.duration) n.start(Math.max(when, 0), Math.max(0, late));
  }

  private async pump(id: number, from: number) {
    try {
      for (let i = 1; id === this.run; i++) {
        while (id === this.run && i * CHUNK - (this.ctx!.currentTime - this.base) > AHEAD) await new Promise((r) => setTimeout(r, 100));
        if (id !== this.run) return;
        const b = await this.mixer.render(this.getProject(), from + i * CHUNK, CHUNK);
        if (id === this.run) this.schedule(b, i * CHUNK);
      }
    } catch (e) { this.onError(e); }
  }

  setVolume(v: number) { if (this.out) this.out.gain.value = v; }
  stop() {
    this.origin = this.time;
    this.playing = false;
    this.run++;
    this.out?.disconnect();
    this.out = null;
  }
}
