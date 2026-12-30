import {
  AudioBufferSource, canEncodeAudio, canEncodeVideo, CanvasSource, MkvOutputFormat, MovOutputFormat, Mp4OutputFormat, Output, StreamTarget, WebMOutputFormat,
  type AudioCodec, type VideoCodec,
} from 'mediabunny';
import { fpsValue, projectDuration, type ExportSink, type NativeEncoder, type Project, type Rational } from '@ove/shared-types';
import { ProjectRenderer, type PictureProvider } from './renderer';

export type Container = 'mp4' | 'mov' | 'webm' | 'mkv' | 'avi';
export type ExportCodec = 'h264' | 'h265' | 'av1' | 'vp9';
export interface ExportSettings {
  container: Container;
  codec: ExportCodec;
  /** Output height; width follows the project's aspect ratio. */
  height: number;
  fps: Rational;
  videoBitrate: number;
  audioBitrate: number;
  includeAudio: boolean;
  hardware: 'prefer-hardware' | 'prefer-software' | 'no-preference';
  /** Project frame range, end exclusive. */
  range: [number, number] | null;
}
export const RESOLUTIONS = [480, 720, 1080, 1440, 2160] as const;
export const CONTAINER_CODECS: Record<Container, ExportCodec[]> = { mp4: ['h264', 'h265', 'av1'], mov: ['h264', 'h265'], webm: ['vp9', 'av1'], mkv: ['h264', 'h265', 'av1', 'vp9'], avi: ['h264'] };
export const MIME: Record<Container, string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo' };
const BUNNY: Record<ExportCodec, VideoCodec> = { h264: 'avc', h265: 'hevc', av1: 'av1', vp9: 'vp9' };

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
/** "1080p" means the short side, so vertical projects export at 1080x1920. */
export function outputSize(p: Project, shortSide: number): { width: number; height: number } {
  const { width: w, height: h } = p.settings, k = shortSide / Math.min(w, h);
  return { width: even(w * k), height: even(h * k) };
}
export const suggestBitrate = (w: number, h: number, fps: number, codec: ExportCodec) =>
  Math.round((w * h * fps * { h264: 0.1, h265: 0.065, vp9: 0.07, av1: 0.055 }[codec]) / 1e5) * 1e5;

export const canExport = (codec: ExportCodec, width: number, height: number, bitrate: number) => canEncodeVideo(BUNNY[codec], { width, height, bitrate });

export interface ExportJob {
  project: Project;
  settings: ExportSettings;
  provider: PictureProvider;
  /** Mixes audio for a time window; null when the project is silent. */
  audio: ((startSec: number, durationSec: number) => Promise<AudioBuffer>) | null;
  sink: ExportSink;
  signal: AbortSignal;
  onProgress(done: number, total: number): void;
}

/** Output frames: [project frame, timestamp, duration], converting frame rate by nearest-earlier frame. */
export function frameSchedule(p: Project, fps: Rational, range: [number, number] | null) {
  const from = range?.[0] ?? 0, to = Math.min(range?.[1] ?? Infinity, projectDuration(p.tracks));
  const src = fpsValue(p.settings.fps), dst = fpsValue(fps), seconds = Math.max(0, to - from) / src;
  return { startSec: from / src, seconds, count: Math.round(seconds * dst), at: (i: number) => Math.min(to - 1, from + Math.floor((i * src) / dst + 1e-6)), dt: 1 / dst };
}

export async function exportProject(job: ExportJob): Promise<void> {
  const { project, settings: s, sink, signal } = job;
  const { width, height } = outputSize(project, s.height);
  const sched = frameSchedule(project, s.fps, s.range);
  if (sched.count < 1) throw new Error('There is nothing on the timeline to export.');
  if (s.container === 'avi') throw new Error('AVI export needs the desktop app with FFmpeg.');
  const format = { mp4: () => new Mp4OutputFormat({ fastStart: false }), mov: () => new MovOutputFormat({ fastStart: false }), webm: () => new WebMOutputFormat(), mkv: () => new MkvOutputFormat() }[s.container]();
  const target = new StreamTarget(new WritableStream({ write: (c) => sink.write(c.data, c.position) }), { chunked: true });
  const output = new Output({ format, target });
  const canvas = new OffscreenCanvas(width, height);
  const renderer = new ProjectRenderer(canvas, job.provider);
  const lost = () => { throw new Error('Export was cancelled.'); };
  try {
    // OffscreenCanvas needs its context before the encoder reads it.
    renderer.compositor.resize(width, height);
    const video = new CanvasSource(canvas, { codec: BUNNY[s.codec], bitrate: s.videoBitrate, keyFrameInterval: 2, hardwareAcceleration: s.hardware });
    output.addVideoTrack(video, { frameRate: fpsValue(s.fps) });
    let audioSource: AudioBufferSource | null = null;
    if (job.audio && s.includeAudio) {
      const prefs: AudioCodec[] = s.container === 'webm' ? ['opus'] : ['aac', 'opus'];
      const opts = { numberOfChannels: 2, sampleRate: project.settings.sampleRate, bitrate: s.audioBitrate };
      let codec: AudioCodec | null = null;
      for (const c of prefs) if (!codec && (await canEncodeAudio(c, opts))) codec = c;
      if (!codec) throw new Error('This browser cannot encode audio. Turn off audio to export video only.');
      audioSource = new AudioBufferSource({ codec, bitrate: s.audioBitrate });
      output.addAudioTrack(audioSource);
    }
    await output.start();
    const CHUNK = 2;
    let audioDone = 0;
    for (let i = 0; i < sched.count; i++) {
      if (signal.aborted) lost();
      const t = i * sched.dt;
      while (audioSource && audioDone < sched.seconds && audioDone <= t) {
        const d = Math.min(CHUNK, sched.seconds - audioDone);
        await audioSource.add(await job.audio!(sched.startSec + audioDone, d));
        audioDone += d;
      }
      await renderer.render(project, sched.at(i), width, height);
      await video.add(t, sched.dt);
      job.onProgress(i + 1, sched.count);
    }
    if (signal.aborted) lost();
    await output.finalize();
    await sink.close();
  } catch (e) {
    if (output.state === 'started' || output.state === 'pending') await output.cancel().catch(() => {});
    await sink.abort().catch(() => {});
    throw e;
  } finally {
    renderer.dispose();
  }
}

/** Renders with the same compositor but encodes through the desktop app's FFmpeg. */
export async function exportNative(job: Omit<ExportJob, 'sink'> & { native: NativeEncoder; locator: string; encodeWav: (b: AudioBuffer) => Uint8Array; joinAudio: (parts: AudioBuffer[]) => AudioBuffer }): Promise<void> {
  const { project, settings: s, native } = job;
  const { width, height } = outputSize(project, s.height), sched = frameSchedule(project, s.fps, s.range);
  if (sched.count < 1) throw new Error('There is nothing on the timeline to export.');
  let wav: Uint8Array | null = null;
  if (job.audio && s.includeAudio) {
    const parts: AudioBuffer[] = [];
    for (let t = 0; t < sched.seconds; t += 10) parts.push(await job.audio(sched.startSec + t, Math.min(10, sched.seconds - t)));
    wav = job.encodeWav(job.joinAudio(parts));
  }
  const session = await native.start({ width, height, fps: s.fps, codec: s.codec, container: s.container, bitrate: s.videoBitrate, audioWav: wav }, job.locator);
  const renderer = new ProjectRenderer(new OffscreenCanvas(width, height), job.provider);
  try {
    for (let i = 0; i < sched.count; i++) {
      if (job.signal.aborted) throw new Error('Export was cancelled.');
      await renderer.render(project, sched.at(i), width, height);
      await native.writeFrame(session, renderer.compositor.readPixels());
      job.onProgress(i + 1, sched.count);
    }
    await native.finish(session);
  } catch (e) {
    await native.cancel(session).catch(() => {});
    throw e;
  } finally {
    renderer.dispose();
  }
}
