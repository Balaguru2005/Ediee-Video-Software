import type { Motion } from '@ove/shared-types';

export const MOTIONS: readonly (readonly [Motion['type'], string])[] = [
  ['none', 'None'], ['bounce', 'Bounce'], ['float', 'Float'], ['pulse', 'Pulse'], ['heartbeat', 'Heartbeat'], ['swing', 'Swing'], ['wiggle', 'Wiggle'], ['spin', 'Spin'], ['blink', 'Blink'],
];

/** Endless movement added on top of a clip's own position and keyframes. dx and dy are fractions of its size. */
export function motionAt(m: Motion, seconds: number): { dx: number; dy: number; scale: number; rotation: number; opacity: number } {
  const o = { dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1 }, t = seconds * m.speed, a = m.amount, w = 2 * Math.PI * t, f = t - Math.floor(t);
  const beat = (at: number) => Math.exp(-(((f - at) / 0.07) ** 2));
  switch (m.type) {
    case 'bounce': o.dy = -Math.abs(Math.sin(w / 2)) * 0.5 * a; break;
    case 'float': o.dy = Math.sin(w / 2) * 0.16 * a; o.dx = Math.cos(w / 4) * 0.1 * a; break;
    case 'pulse': o.scale = 1 + Math.sin(w) * 0.25 * a; break;
    case 'heartbeat': o.scale = 1 + (beat(0.2) + 0.7 * beat(0.45)) * 0.4 * a; break;
    case 'swing': o.rotation = Math.sin(w / 2) * 40 * a; break;
    case 'wiggle': o.rotation = Math.sin(w * 3) * 12 * a; o.dx = Math.sin(w * 2.3) * 0.05 * a; break;
    case 'spin': o.rotation = (t * 180) % 360; break;
    case 'blink': o.opacity = f < 0.5 ? 1 : 1 - a; break;
  }
  return o;
}
