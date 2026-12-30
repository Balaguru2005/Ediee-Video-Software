import { AudioBufferSink, type Input } from 'mediabunny';
import { clipEnd, clipSourceSpanUs, framesToSeconds, fpsValue, US, type ByteSource, type Clip, type MediaAsset, type Project } from '@ove/shared-types';
import { openInput } from '@ove/media-engine';
import { hasCharacter, type Character } from './character';
import { softLimit } from './dsp';
import { audibleClips, duckRanges, gainAt, type AudibleClip } from './gain';
import { dsp } from './worker-client';

interface Pcm { channels: Float32Array<ArrayBuffer>[]; rate: number; /** Source time of sample 0. */ start: number }

/** Decodes [from, to) seconds of a file. Gaps are silent. */
export async function decodeRange(sink: AudioBufferSink, from: number, to: number): Promise<Pcm | null> {
  let pcm: Pcm | null = null;
  for await (const w of sink.buffers(Math.max(0, from), to)) {
    const b = w.buffer;
    if (!pcm) {
      const len = Math.max(1, Math.ceil((to - from) * b.sampleRate));
      pcm = { rate: b.sampleRate, start: from, channels: Array.from({ length: Math.min(2, b.numberOfChannels) }, () => new Float32Array(len)) };
    }
    const at = Math.round((w.timestamp - from) * pcm.rate), skip = Math.max(0, -at);
    pcm.channels.forEach((dst, c) => {
      const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1)).subarray(skip, skip + Math.max(0, dst.length - Math.max(0, at)));
      if (src.length) dst.set(src, Math.max(0, at));
    });
  }
  return pcm;
}

const needsProcessing = (c: Clip) => c.speed !== 1 || !!c.warp || c.reversed || c.audio.pitch !== 0 || c.audio.noiseReduction > 0 || hasCharacter(c.audio);
const TAIL = 3;

/** Renders any window of the project's audio. Preview and export both go through here. */
export class AudioMixer {
  private media = new Map<string, Promise<{ input: Input; sink: AudioBufferSink } | null>>();
  private processed = new Map<string, Promise<Pcm | null>>();
  private impulse: AudioBuffer | null = null;

  constructor(private readonly open: (locator: string) => Promise<ByteSource>) {}

  private source(m: MediaAsset) {
    let s = this.media.get(m.locator);
    if (!s) {
      s = (async () => {
        try {
          const input = openInput(await this.open(m.locator)), t = await input.getPrimaryAudioTrack();
          return t && { input, sink: new AudioBufferSink(t) };
        } catch (e) { console.warn('Audio unavailable', e); return null; }
      })();
      this.media.set(m.locator, s);
    }
    return s;
  }

  async decode(m: MediaAsset, from: number, to: number) { const s = await this.source(m); return s && decodeRange(s.sink, from, to); }

  /** Whole-clip processing for operations that cannot be done chunk by chunk. Sample 0 is the clip start. */
  private process(p: Project, c: Clip, m: MediaAsset) {
    const span = clipSourceSpanUs(c, p.settings.fps), a = c.audio;
    const character: Character = { voice: a.voice, drive: a.drive, lofi: a.lofi, vinyl: a.vinyl, loudness: a.loudness };
    const key = [m.locator, c.sourceInUs, span, c.speed, c.reversed, a.pitch, a.noiseReduction, ...Object.values(character), c.warp?.join() ?? ''].join('|');
    let r = this.processed.get(key);
    if (!r) {
      r = (async () => {
        const pcm = await this.decode(m, c.sourceInUs / US, (c.sourceInUs + span) / US);
        return pcm && { ...pcm, start: 0, channels: await dsp.process(pcm.channels, pcm.rate, { speed: c.speed, reversed: c.reversed, pitch: a.pitch, noise: a.noiseReduction, character, warp: c.warp }) };
      })();
      this.processed.set(key, r);
      if (this.processed.size > 12) this.processed.delete(this.processed.keys().next().value!);
      r.catch(() => this.processed.delete(key));
    }
    return r;
  }

  /** Stereo mix of [startSec, startSec + durSec). */
  async render(p: Project, startSec: number, durSec: number): Promise<AudioBuffer> {
    const rate = p.settings.sampleRate, fps = fpsValue(p.settings.fps), end = startSec + durSec;
    const hasTail = (a: AudibleClip) => a.clip.audio.reverb > 0 || a.clip.audio.echo > 0;
    const wet = (a: AudibleClip) => hasTail(a) ? TAIL : a.clip.audio.voiceEnhance || a.clip.audio.eqLow || a.clip.audio.eqMid || a.clip.audio.eqHigh ? 0.25 : 0;
    const live = audibleClips(p).filter((a) => a.from / fps < end && a.to / fps + (hasTail(a) ? TAIL : 0) > startSec);
    // Start early so filters and tails have settled by the time the window begins.
    const pre = Math.min(startSec, live.reduce((m, a) => Math.max(m, wet(a)), 0)), t0 = startSec - pre;
    const samples = Math.max(1, Math.round(durSec * rate)), skip = Math.round(pre * rate);
    const ctx = new OfflineAudioContext(2, skip + samples, rate), ducks = duckRanges(p);
    await Promise.all(live.map((a) => this.connect(ctx, p, a, t0, end, ducks)));
    const mix = await ctx.startRendering(), out = new AudioBuffer({ length: samples, numberOfChannels: 2, sampleRate: rate });
    for (let c = 0; c < 2; c++) { const d = mix.getChannelData(c).slice(skip, skip + samples); softLimit(d); out.copyToChannel(d, c); }
    return out;
  }

  private async connect(ctx: OfflineAudioContext, p: Project, a: AudibleClip, t0: number, end: number, ducks: [number, number][]) {
    const { clip: c } = a, m = p.media[c.mediaId!]!, r = p.settings.fps, fps = fpsValue(r);
    const from = Math.max(t0, a.from / fps), to = Math.min(end, a.to / fps), clipStart = framesToSeconds(c.start, r);
    if (to <= from) return;
    let pcm: Pcm | null, srcAt: number;
    if (needsProcessing(c)) { pcm = await this.process(p, c, m); srcAt = from - clipStart; }
    else { srcAt = c.sourceInUs / US + from - clipStart; pcm = await this.decode(m, Math.max(0, srcAt - 0.01), srcAt + (to - from) + 0.01); }
    if (!pcm) return;
    const buf = new AudioBuffer({ length: Math.max(1, pcm.channels[0]!.length), numberOfChannels: pcm.channels.length, sampleRate: pcm.rate });
    pcm.channels.forEach((d, i) => buf.copyToChannel(d, i));
    const node = new AudioBufferSourceNode(ctx, { buffer: buf });
    const offset = srcAt - pcm.start, lead = Math.max(0, -offset);
    if (to - from - lead <= 0) return;
    node.start(from - t0 + lead, Math.max(0, offset), to - from - lead);

    let head: AudioNode = node;
    const chain = (n: AudioNode) => { head.connect(n); head = n; };
    const s = c.audio;
    if (s.voiceEnhance) {
      chain(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 85 }));
      chain(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 300, Q: 1, gain: -2 }));
      chain(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 3200, Q: 0.8, gain: 4 }));
      chain(new DynamicsCompressorNode(ctx, { threshold: -24, ratio: 3, attack: 0.005, release: 0.15 }));
    }
    if (s.eqLow) chain(new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 200, gain: s.eqLow }));
    if (s.eqMid) chain(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1000, Q: 0.7, gain: s.eqMid }));
    if (s.eqHigh) chain(new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 4000, gain: s.eqHigh }));
    const gain = new GainNode(ctx, { gain: 0 }), n = Math.max(2, Math.ceil((to - from) * 100) + 1);
    gain.gain.setValueCurveAtTime(Float32Array.from({ length: n }, (_, i) => gainAt(p, a, Math.min(a.to - 1e-4, (from + ((to - from) * i) / (n - 1)) * fps), ducks)), from - t0, to - from);
    chain(gain);
    if (s.pan) chain(new StereoPannerNode(ctx, { pan: s.pan }));
    head.connect(ctx.destination);
    if (s.echo > 0) {
      const d = new DelayNode(ctx, { delayTime: s.echoDelay, maxDelayTime: 2 }), fb = new GainNode(ctx, { gain: s.echo * 0.6 }), w = new GainNode(ctx, { gain: s.echo * 0.7 });
      head.connect(d).connect(fb).connect(d);
      d.connect(w).connect(ctx.destination);
    }
    if (s.reverb > 0) head.connect(new ConvolverNode(ctx, { buffer: this.reverb(ctx.sampleRate) })).connect(new GainNode(ctx, { gain: s.reverb })).connect(ctx.destination);
  }

  /** Synthetic decaying-noise room. Seeded, so exports are repeatable. */
  private reverb(rate: number): AudioBuffer {
    if (this.impulse?.sampleRate === rate) return this.impulse;
    const b = new AudioBuffer({ length: Math.round(rate * 2), numberOfChannels: 2, sampleRate: rate });
    let seed = 1;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff - 1) * Math.exp((-i / rate) * 4); } }
    return (this.impulse = b);
  }

  async invalidate() { const all = [...this.media.values()]; this.media.clear(); this.processed.clear(); for (const m of all) (await m)?.input.dispose(); }
}

export const audibleEnd = (p: Project) => p.tracks.reduce((m, t) => Math.max(m, ...t.clips.map(clipEnd)), 0);
export const hasAudio = (p: Project) => audibleClips(p).length > 0;
export const channelsOf = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
