import type { AudioSettings, Clip, MediaAsset, Project, ProjectSettings, TextStyle, Track, Transform, Transition } from './schema';
import { SCHEMA_VERSION } from './schema';

export const newId = (): string => crypto.randomUUID();

export const defaultSettings = (): ProjectSettings => ({
  width: 1920, height: 1080, fps: { num: 30, den: 1 }, sampleRate: 48000, background: '#000000',
});

export const defaultTransform = (): Transform => ({
  x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, flipH: false, flipV: false,
  fit: 'contain', crop: { left: 0, top: 0, right: 0, bottom: 0 }, blend: 'normal', smoothPath: false,
});

export const defaultAudio = (): AudioSettings => ({
  volume: 1, muted: false, fadeIn: 0, fadeOut: 0, pan: 0, pitch: 0, noiseReduction: 0,
  eqLow: 0, eqMid: 0, eqHigh: 0, reverb: 0, echo: 0, echoDelay: 0.3, voiceEnhance: false, duck: false,
  voice: 'none', drive: 0, lofi: 0, vinyl: 0, loudness: false,
});

export const defaultText = (content = 'Your text'): TextStyle => ({
  content, fontFamily: 'Arial', fontMediaId: null, fontSize: 96, bold: true, italic: false, color: '#ffffff',
  align: 'center', letterSpacing: 0, lineHeight: 1.2, outlineColor: '#000000', outlineWidth: 0,
  shadowColor: '#000000', shadowBlur: 0, shadowX: 0, shadowY: 0, backgroundColor: '#000000',
  backgroundOpacity: 0, backgroundPadding: 24, backgroundRadius: 12, maxWidth: 0.9,
  animationIn: 'none', animationOut: 'none', animationFrames: 15,
  highlight: 'none', highlightColor: '#ffd166', gradientColor: null,
});

export const defaultTransition = (type = 'dissolve', duration = 15): Transition => ({
  type, duration, direction: 'left', intensity: 1, easing: { bezier: [0.42, 0, 0.58, 1] },
});

export function createClip(init: Partial<Clip> & Pick<Clip, 'kind' | 'start' | 'duration'>): Clip {
  return {
    id: newId(), name: 'Clip', mediaId: null, sourceInUs: 0, speed: 1, reversed: false, warp: null, groupId: null,
    transform: defaultTransform(),
    chroma: { enabled: false, color: '#00ff00', similarity: 0.3, smoothness: 0.1, spill: 0.5, shrink: 0, clipLow: 0, clipHigh: 1 },
    mask: { shape: 'none', x: 0.5, y: 0.5, width: 0.5, height: 0.5, rotation: 0, feather: 0.05, invert: false },
    matteMediaId: null, matteEnabled: false, stabilization: null, effects: [], keyframes: {}, motion: { type: 'none', speed: 1, amount: 0.5 }, adjustment: false,
    audio: defaultAudio(), text: init.kind === 'text' ? defaultText() : null, transitionIn: null, transitionOut: null,
    ...init,
  };
}

export const createTrack = (kind: Track['kind'], name: string): Track => ({
  id: newId(), kind, name, locked: false, hidden: false, muted: false, volume: 1, duckSource: false, clips: [],
});

export const createMedia = (init: Partial<MediaAsset> & Pick<MediaAsset, 'kind' | 'name' | 'locator'>): MediaAsset => ({
  id: newId(), mimeType: '', size: 0, durationUs: 0, width: 0, height: 0, frameRate: 0, hasVideo: false,
  hasAudio: false, videoCodec: null, audioCodec: null, proxyLocator: null, generated: false, folder: '', ...init,
});

export function createProject(name: string, settings: Partial<ProjectSettings> = {}): Project {
  const now = Date.now();
  return {
    schemaVersion: SCHEMA_VERSION, id: newId(), name, createdAt: now, modifiedAt: now,
    settings: { ...defaultSettings(), ...settings }, media: {},
    tracks: [createTrack('video', 'Video 1'), createTrack('text', 'Text 1'), createTrack('audio', 'Audio 1')],
    markers: [],
  };
}
