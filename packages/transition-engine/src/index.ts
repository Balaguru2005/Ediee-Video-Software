import type { Clip, Track, Transition } from '@ove/shared-types';
import { clipEnd } from '@ove/shared-types';
import { PREMIUM_TRANSITIONS } from './premium';

export const TRANSITION_CATEGORIES = ['Basic', 'Camera', '3D', 'Light', 'Reveal', 'Liquid', 'Glitch'] as const;
export type TransitionCategory = (typeof TRANSITION_CATEGORIES)[number];
export interface TransitionDef {
  type: string;
  name: string;
  category: TransitionCategory;
  directional: boolean;
  /**
   * GLSL body of `vec4 trans(vec2 uv, float t)`; t is eased progress 0..1.
   * Available: from(uv), to(uv), maskAt(uv), u_dir (unit vector of motion), u_amount, u_res, hash(), noise2(), fbm(),
   * fromM/toM (mirrored past the edge), snap() (sharp ease), hump() (0 at both ends, 1 midway), lit() (adds light),
   * card() (perspective plane) and panel() (rounded rectangle distance).
   */
  glsl: string;
}
const T = (type: string, name: string, category: TransitionCategory, glsl: string, directional = false): TransitionDef => ({ type, name, category, glsl, directional });

export const TRANSITIONS: readonly TransitionDef[] = [
  T('dissolve', 'Cross dissolve', 'Basic', `return mix(from(uv), to(uv), t);`),
  T('fade', 'Fade through black', 'Basic', `vec4 k = vec4(0.0, 0.0, 0.0, 1.0); return t < 0.5 ? mix(from(uv), k * max(from(uv).a, to(uv).a), t * 2.0) : mix(k * max(from(uv).a, to(uv).a), to(uv), t * 2.0 - 1.0);`),
  T('slide', 'Slide', 'Basic', `vec4 b = to(uv - u_dir * (t - 1.0)); vec4 a = from(uv - u_dir * t); return b + a * (1.0 - b.a);`, true),
  T('zoom', 'Zoom', 'Camera', `float z = 1.0 + u_amount * 2.0; vec4 a = from((uv - 0.5) / mix(1.0, z, t) + 0.5); vec4 b = to((uv - 0.5) / mix(1.0 / z, 1.0, t) + 0.5); return mix(a, b, smoothstep(0.3, 0.7, t));`),
  T('spin', 'Spin', 'Camera', `float r = 3.14159 * u_amount; vec4 a = from(rot(uv, r * t)); vec4 b = to(rot(uv, r * (t - 1.0))); return mix(a, b, smoothstep(0.35, 0.65, t));`),
  T('wipe', 'Wipe', 'Basic', `float p = dot(uv - 0.5, u_dir) + 0.5; float s = 0.002 + 0.15 * (1.0 - u_amount); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), p));`, true),
  T('glitch', 'Glitch', 'Glitch', `float k = floor(t * 14.0), e = (1.0 - abs(t * 2.0 - 1.0)) * u_amount; float o = (hash(vec2(floor(uv.y * 20.0), k)) - 0.5) * 0.35 * e; vec2 w = uv + vec2(o, 0.0), c = vec2(0.02 * e, 0.0); bool s = hash(vec2(floor(uv.y * 8.0), k + 3.0)) < t; vec4 m = s ? to(w) : from(w), r = s ? to(w + c) : from(w + c), b = s ? to(w - c) : from(w - c); if (t <= 0.0) return from(uv); if (t >= 1.0) return to(uv); return vec4(r.r, m.g, b.b, max(m.a, max(r.a, b.a)));`),
  T('blur', 'Blur', 'Basic', `float r = (1.0 - abs(t * 2.0 - 1.0)) * 0.06 * u_amount; vec4 a = vec4(0.0); for (int i = 0; i < 40; i++) { float f = float(i) + 0.5, q = sqrt(f / 40.0) * r, n = f * 2.39996; vec2 o = vec2(cos(n), sin(n) * u_res.x / u_res.y) * q; a += mix(from(uv + o), to(uv + o), t); } return a / 40.0;`),
  T('light-leak', 'Light leak', 'Light', `vec4 m = mix(from(uv), to(uv), smoothstep(0.35, 0.65, t)); float e = 1.0 - abs(t * 2.0 - 1.0); vec2 q = uv - vec2(t * 1.4 - 0.2, 0.4); vec3 l = vec3(1.0, 0.6, 0.25) * exp(-dot(q, q) * 4.0) * e * 2.0 * u_amount; return vec4(min(1.0 - (1.0 - m.rgb) * (1.0 - min(l, 1.0)), max(m.a, lum(l))), max(m.a, min(lum(l), 1.0)));`),
  T('circle', 'Circle mask', 'Reveal', `float a = u_res.x / u_res.y; float d = length((uv - 0.5) * vec2(a, 1.0)) / length(vec2(a, 1.0) * 0.5); float s = 0.01 + 0.2 * (1.0 - u_amount); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), d));`),
  T('flash', 'White flash', 'Light', `vec4 m = t < 0.5 ? from(uv) : to(uv); float e = pow(1.0 - abs(t * 2.0 - 1.0), 2.0) * u_amount; return vec4(mix(m.rgb, vec3(m.a), e), m.a);`),
  T('push-blur', 'Whip pan', 'Camera', `float e = 1.0 - abs(t * 2.0 - 1.0); vec4 a = vec4(0.0); for (int i = 0; i < 24; i++) { vec2 w = uv - u_dir * (t + (float(i) / 23.0 - 0.5) * 0.3 * e * u_amount); vec4 b = to(w + u_dir); a += b + from(w) * (1.0 - b.a); } return a / 24.0;`, true),
  T('blinds', 'Blinds', 'Reveal', `float p = fract(dot(uv, abs(u_dir)) * 8.0); float s = 0.02 + 0.2 * (1.0 - u_amount); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), p));`, true),
  T('mosaic', 'Mosaic', 'Glitch', `float e = 1.0 - abs(t * 2.0 - 1.0); float n = mix(300.0, 12.0, sqrt(e) * u_amount); vec2 b = vec2(1.0, u_res.x / u_res.y) / n; vec2 w = e < 0.04 ? uv : (floor(uv / b) + 0.5) * b; return mix(from(w), to(w), smoothstep(0.4, 0.6, t));`),
  T('scatter', 'Scattered tiles', 'Reveal', `vec2 g = floor(uv * vec2(14.0, 14.0 * u_res.y / u_res.x)); float h = hash(g + 3.0), s = 0.02 + 0.3 * (1.0 - u_amount); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), h));`),
  T('clock', 'Clock sweep', 'Reveal', `vec2 q = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0); float p = fract(atan(q.x, q.y) / 6.28318 + 1.0), s = 0.005 + 0.15 * (1.0 - u_amount); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), p));`),
  T('ripple', 'Ripple', 'Liquid', `float e = 1.0 - abs(t * 2.0 - 1.0); vec2 q = uv - 0.5; float d = length(q) + 0.0001; vec2 w = clamp(uv + q / d * sin(d * 40.0 - t * 12.0) * 0.04 * e * u_amount, 0.001, 0.999); return mix(from(w), to(w), smoothstep(0.2, 0.8, t));`),
  T('fade-white', 'Fade through white', 'Basic', `vec4 a = from(uv), b = to(uv); float al = max(a.a, b.a); return t < 0.5 ? mix(a, vec4(al), t * 2.0) : mix(vec4(al), b, t * 2.0 - 1.0);`),
  T('push', 'Push', 'Basic', `vec4 b = to(uv - u_dir * (t - 1.0)); vec4 a = from(uv - u_dir * t); return a + b * (1.0 - a.a);`, true),
  T('doors', 'Opening doors', '3D', `vec2 x = abs(u_dir); float c = dot(uv, x) - 0.5; vec4 a = abs(c) > t * 0.5 ? from(uv - x * sign(c) * t * 0.5) : vec4(0.0); vec4 b = to((uv - 0.5) / mix(1.0 + 0.25 * u_amount, 1.0, t) + 0.5); return a + b * (1.0 - a.a);`, true),
  T('zoom-blur', 'Zoom rush', 'Camera', `float e = 1.0 - abs(t * 2.0 - 1.0); vec4 a = vec4(0.0); for (int i = 0; i < 28; i++) { float z = 1.0 - e * u_amount * (0.35 + float(i) / 27.0 * 0.35); vec2 w = (uv - 0.5) * z + 0.5; a += mix(from(w), to(w), smoothstep(0.4, 0.6, t)); } return a / 28.0;`),
  T('vortex', 'Vortex', 'Camera', `float e = 1.0 - abs(t * 2.0 - 1.0); float d = length((uv - 0.5) * vec2(u_res.x / u_res.y, 1.0)); vec2 w = rot(uv, e * e * u_amount * 7.0 * max(0.0, 1.0 - d)); w = clamp(w, 0.001, 0.999); return mix(from(w), to(w), smoothstep(0.35, 0.65, t));`),
  T('box-turn', 'Box turn', '3D', `vec2 x = abs(u_dir); float s = u_dir.x + u_dir.y; float p = dot(uv, x); if (s > 0.0) p = 1.0 - p; float q = 1.0 - t; bool old = p < q; float f = old ? p / max(q, 0.0001) : (p - q) / max(t, 0.0001); float sh = old ? t : 1.0 - t;
    float k = 1.0 + (old ? (1.0 - f) : f) * sh * 0.45 * u_amount; if (s > 0.0) f = 1.0 - f; vec2 y = 1.0 - x; vec2 w = x * f + y * ((uv - 0.5) * k + 0.5); vec4 c = old ? from(w) : to(w); return vec4(c.rgb * (1.0 - sh * 0.55), c.a);`, true),
  T('page-lift', 'Page peel', '3D', `vec2 n = normalize(u_dir + vec2(abs(u_dir.y), abs(u_dir.x)) * 0.35); float hi = 0.5 * (abs(n.x) + abs(n.y)); float edge = mix(hi + 0.02, -hi - 0.32, t); float p = -dot(uv - 0.5, n); float d = p - edge; float r = 0.15;
    if (d > r) { vec4 b = to(uv); return vec4(b.rgb * (1.0 - 0.45 * exp(-(d - r) * 14.0) * smoothstep(0.0, 0.1, t)), b.a); } vec2 m = uv + n * 2.0 * d; vec4 back = from(m); if (d > 0.0) { vec4 b = to(uv); float sh = 0.72 + 0.28 * sin(d / r * 3.14159); vec4 k = vec4(mix(back.rgb, vec3(back.a), 0.55) * sh, back.a); return k + b * 0.6 * (1.0 - k.a); } return from(uv);`, true),
  T('rgb-wipe', 'Prism wipe', 'Glitch', `float p = dot(uv - 0.5, u_dir) + 0.5, g = 0.05 + 0.3 * u_amount; vec4 a = from(uv), b = to(uv); vec3 k = smoothstep(vec3(0.0), vec3(0.03), vec3(p) - 1.0 + t * (1.03 + g * 2.0) - vec3(0.0, g, g * 2.0)); vec3 c = mix(a.rgb, b.rgb, k); return vec4(c, max(mix(a.a, b.a, k.g), max(c.r, max(c.g, c.b))));`, true),
  T('ember', 'Burn away', 'Light', `float n = 0.0, w = 0.5; vec2 q = uv * vec2(u_res.x / u_res.y, 1.0) * 5.0; for (int i = 0; i < 4; i++) { vec2 g = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); n += w * mix(mix(hash(g), hash(g + vec2(1.0, 0.0)), f.x), mix(hash(g + vec2(0.0, 1.0)), hash(g + 1.0), f.x), f.y); q *= 2.03; w *= 0.5; }
    float d = n / 0.9375 - t * 1.3 + 0.15; vec4 c = d > 0.0 ? from(uv) : to(uv); float e = exp(-abs(d) * 28.0) * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.92, t) * (0.4 + u_amount); return vec4(min(c.rgb + vec3(1.0, 0.42, 0.08) * e * c.a, vec3(c.a)), c.a);`),
  T('luma-melt', 'Bright melt', 'Liquid', `float l = 1.0 - lum(from(uv).rgb), s = 0.05 + 0.3 * (1.0 - u_amount); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), l));`),
  T('diamond', 'Diamond', 'Reveal', `vec2 q = abs(uv - 0.5) * vec2(u_res.x / u_res.y, 1.0); float d = (q.x + q.y) / (0.5 * (u_res.x / u_res.y + 1.0)), s = 0.01 + 0.2 * (1.0 - u_amount); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), d));`),
  T('heart', 'Heart', 'Reveal', `vec2 q = (uv - vec2(0.5, 0.46)) * vec2(u_res.x / u_res.y, 1.0); float r = t * t * 3.2 + 0.0001; q /= r; q.x = abs(q.x); q.y -= sqrt(q.x) * 0.45; return length(q) < 0.5 && t > 0.0 ? to(uv) : from(uv);`),
  T('luma-mask', 'Custom mask image', 'Basic', `float s = 0.02 + 0.3 * (1.0 - u_amount); float m = maskAt(uv); return mix(to(uv), from(uv), smoothstep(t * (1.0 + s) - s, t * (1.0 + s), m));`),
  ...PREMIUM_TRANSITIONS,
];
const byType = new Map(TRANSITIONS.map((t) => [t.type, t]));
export const getTransition = (type: string) => byType.get(type);

/** Direction the picture travels, in UV space with y up. */
export const directionVector = (d: Transition['direction']): [number, number] => ({ left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] } as const)[d] as [number, number];

export interface ActiveTransition { transition: Transition; from: Clip | null; to: Clip | null; start: number; end: number }

/**
 * Windows on a track. Between touching clips the window is centred on the cut and
 * never reaches past half of either clip, so neighbouring windows cannot overlap.
 */
export function transitionWindows(track: Track): ActiveTransition[] {
  const out: ActiveTransition[] = [];
  track.clips.forEach((c, i) => {
    const prev = track.clips[i - 1], next = track.clips[i + 1];
    const joined = !!prev && clipEnd(prev) === c.start;
    if (c.transitionIn) {
      if (joined) {
        const half = Math.max(1, Math.min(Math.ceil(c.transitionIn.duration / 2), Math.ceil(prev.duration / 2), Math.ceil(c.duration / 2)));
        out.push({ transition: c.transitionIn, from: prev, to: c, start: c.start - half, end: c.start + half });
      } else out.push({ transition: c.transitionIn, from: null, to: c, start: c.start, end: c.start + Math.min(c.transitionIn.duration, Math.ceil(c.duration / 2)) });
    }
    if (c.transitionOut && !(next && next.start === clipEnd(c)))
      out.push({ transition: c.transitionOut, from: c, to: null, start: clipEnd(c) - Math.min(c.transitionOut.duration, Math.floor(c.duration / 2)), end: clipEnd(c) });
  });
  return out;
}

export function activeTransition(track: Track, frame: number): (ActiveTransition & { progress: number }) | null {
  const w = transitionWindows(track).find((x) => frame >= x.start && frame < x.end);
  return w ? { ...w, progress: (frame - w.start + 0.5) / (w.end - w.start) } : null;
}
