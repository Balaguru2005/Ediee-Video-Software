import type { TransitionCategory, TransitionDef } from './index';

const T = (type: string, name: string, category: TransitionCategory, glsl: string, directional = false): TransitionDef => ({ type, name, category, glsl, directional });

/**
 * Averages `n` moments around the current one, like an open camera shutter. The body reads `s` (sharp eased
 * progress at that moment) and sets `c`. The shutter closes at both ends, so the first and last frames are exact.
 */
const shutter = (n: number, open: number, body: string) =>
  `vec4 acc = vec4(0.0); float jit = hash(gl_FragCoord.xy), wide = ${open.toFixed(3)} * hump(t) * u_amount;
   for (int i = 0; i < ${n}; i++) { float s = snap(clamp(t + ((float(i) + jit) / ${n}.0 - 0.5) * wide, 0.0, 1.0)); vec4 c; ${body} acc += c; } return acc / ${n}.0;`;
/** Zooms through the cut at a constant rate; negative `k` pulls out. */
const punch = (k: number) => shutter(28, 0.22, `float z = exp(${k.toFixed(2)} * (s < 0.5 ? s : s - 1.0)); vec2 w = (uv - 0.5) / z + 0.5; c = s < 0.5 ? fromM(w) : toM(w);`);
/** Share of the way through for a piece that starts later the larger `d` (0..1) is. */
const late = (d: string, k: number) => `clamp(t * ${(1 + k).toFixed(2)} - (${d}) * ${k.toFixed(2)}, 0.0, 1.0)`;
const ASPECT = `vec2 k = vec2(u_res.x / u_res.y, 1.0);`;

export const PREMIUM_TRANSITIONS: readonly TransitionDef[] = [
  // Camera: edges are mirrored, so a fast move never shows a gap.
  T('whip-smooth', 'Seamless whip', 'Camera', shutter(32, 0.24, `c = s < 0.5 ? fromM(uv - u_dir * 2.0 * s) : toM(uv - u_dir * 2.0 * (s - 1.0));`), true),
  T('punch-in', 'Punch in', 'Camera', punch(2.6)),
  T('punch-out', 'Pull out', 'Camera', punch(-2.6)),
  T('camera-roll', 'Camera roll', 'Camera', shutter(32, 0.2, `vec2 w = rot(uv, 3.14159 * (s < 0.5 ? s : s - 1.0)); w = (w - 0.5) / (1.0 + 0.5 * hump(s)) + 0.5; c = s < 0.5 ? fromM(w) : toM(w);`)),
  T('arc-swing', 'Arc swing', 'Camera', shutter(32, 0.22,
    `vec2 pv = vec2(0.5) - vec2(abs(u_dir.y), abs(u_dir.x)) * 1.1; float r = 1.7 * (u_dir.y - u_dir.x) * (s < 0.5 ? s : s - 1.0); vec2 w = rot(uv - pv + 0.5, r) + pv - 0.5; c = s < 0.5 ? fromM(w) : toM(w);`), true),
  T('lens-punch', 'Lens punch', 'Camera',
    `float h = hump(t); ${ASPECT} vec2 q = uv - 0.5; float d = dot(q * k, q * k); vec4 acc = vec4(0.0), sum = vec4(0.0); float jit = hash(gl_FragCoord.xy);
     for (int i = 0; i < 24; i++) { float f = (float(i) + jit) / 24.0; vec3 b = clamp(vec3(1.0 - f * 2.0, 1.0 - abs(f * 2.0 - 1.0), f * 2.0 - 1.0), 0.0, 1.0); vec4 g = vec4(b, (b.r + b.g + b.b) / 3.0);
       vec2 w = 0.5 + q * (1.0 - h * u_amount * (0.55 - (1.1 + f * 1.1) * d)); acc += mix(fromM(w), toM(w), smoothstep(0.38, 0.62, t)) * g; sum += g; } return acc / sum;`),
  T('elastic-slide', 'Elastic slide', 'Camera',
    `float x = smoothstep(0.0, 1.0, t) - 1.0, a = 1.4 * u_amount, e = 1.0 + (a + 1.0) * x * x * x + a * x * x; float p = dot(uv - 0.5, u_dir) - (e - 1.0) - 0.5; if (p < 0.0) return toM(uv - u_dir * (e - 1.0));
     vec4 c = fromM(uv - u_dir * e * 0.3); return vec4(c.rgb * (1.0 - 0.35 * t) * (1.0 - 0.6 * exp(-p * 14.0) * smoothstep(0.0, 0.15, t)), c.a);`, true),

  // 3D: true perspective, traced per pixel.
  T('cube-3d', 'Cube 3D', '3D',
    `float g = u_dir.x + u_dir.y, half_ = 0.5 * dot(vec2(u_res.x / u_res.y, 1.0), abs(u_dir)), s = smoothstep(0.0, 1.0, t), a = g * 1.570796 * s, z = half_ + (0.3 + 0.7 * u_amount) * hump(t) * half_;
     vec3 f = card(uv, a, z, half_), b = card(uv, a - g * 1.570796, z, half_); vec4 cf = from(f.xy) * f.z, cb = to(b.xy) * b.z; cf.rgb *= mix(1.0, 0.25, s); cb.rgb *= mix(0.25, 1.0, s); return cb + cf * (1.0 - cb.a);`, true),
  T('card-flip', 'Card flip', '3D',
    `float g = u_dir.x + u_dir.y, s = smoothstep(0.0, 1.0, t), a = g * 3.14159 * s; bool old = s < 0.5; vec3 f = card(uv, old ? a : a - g * 3.14159, 0.9 * hump(t) * (0.4 + 0.6 * u_amount), 0.0);
     vec4 c = (old ? from(f.xy) : to(f.xy)) * f.z; float e = abs(sin(a)); c.rgb *= 1.0 - 0.55 * e; float gl = exp(-pow((dot(f.xy, vec2(0.7, 0.4)) - t * 1.3) * 7.0, 2.0)) * e * 0.5; return vec4(min(c.rgb + gl * c.a, vec3(c.a)), c.a);`, true),
  T('card-stack', 'Card stack', '3D',
    `${ASPECT} float h = hump(t), r = 0.07 * min(1.0, h * 2.0), px = 1.5 / u_res.y; vec2 w = uv - u_dir * (t - 1.0); float d = panel((w - 0.5) * k, k * 0.5, r); vec4 b = to(w) * (1.0 - smoothstep(-px, px, d - px));
     float z = 1.0 - 0.2 * t * u_amount; vec2 v = (uv - 0.5) / z + 0.5; vec4 a = from(v) * (1.0 - smoothstep(-px, px, panel((v - 0.5) * k, k * 0.5, r) - px)); a.rgb *= (1.0 - 0.5 * t) * (1.0 - 0.6 * exp(-max(d, 0.0) * 9.0) * h); return b + a * (1.0 - b.a);`, true),
  T('accordion', 'Paper fold', '3D',
    `vec2 x = abs(u_dir); float g = u_dir.x + u_dir.y, p = dot(uv, x), wd = 1.0 - t; if (g > 0.0) p = 1.0 - p; vec4 b = to(uv); if (p >= wd) return vec4(b.rgb * (1.0 - 0.55 * exp(-(p - wd) * 12.0) * hump(t)), b.a);
     float f = p / max(wd, 0.0001), z = fract(f * 4.0), tri = 1.0 - abs(z * 2.0 - 1.0); vec2 y = 1.0 - x; float o = g > 0.0 ? 1.0 - f : f; vec2 w = x * o + y * ((uv - 0.5) * (1.0 + tri * t * 0.22 * u_amount) + 0.5); vec4 a = from(w);
     a.rgb *= 1.0 - t * (z < 0.5 ? 0.12 + 0.2 * tri : 0.7 - 0.3 * tri); return a + b * (1.0 - a.a);`, true),
  T('flip-tiles', 'Flip tiles', '3D',
    `vec2 n = vec2(10.0, max(1.0, floor(10.0 * u_res.y / u_res.x + 0.5))), g = floor(uv * n), l = fract(uv * n) - 0.5, m = (g + 0.5) / n; float d = clamp(0.5 - dot(m - 0.5, -u_dir) * 0.8 + (hash(g) - 0.5) * 0.2, 0.0, 1.0), q = smoothstep(0.0, 1.0, ${late('d', 1.2)}), cs = cos(q * 3.14159);
     vec2 x = abs(u_dir); float a = dot(l, x) / max(abs(cs), 0.001); if (abs(a) > 0.5) return vec4(0.0); vec2 w = (g + 0.5 + x * a + (1.0 - x) * l) / n; vec4 c = q < 0.5 ? from(w) : to(w); float e = 1.0 - abs(cs); return vec4(min(c.rgb * (1.0 - 0.5 * e) + c.a * 0.25 * e * e * u_amount, vec3(c.a)), c.a);`, true),

  // Light
  T('film-burn', 'Film burn', 'Light',
    `${ASPECT} float h = hump(t); vec2 q = uv * k * 2.0; float n = fbm(q + vec2(t * 1.6, -t * 0.7)) + 0.35 * fbm(q * 2.3 - t * 2.0) - 0.17 + abs(uv.x - 0.5) * 0.35; float f = smoothstep(0.0, 1.0, n - 0.95 + h * 0.85) * (0.4 + 0.6 * u_amount);
     return lit(mix(from(uv), to(uv), smoothstep(0.4, 0.6, t)), vec3(1.5, 0.42, 0.08) * f + vec3(0.3, 0.6, 0.4) * f * f * f);`),
  T('light-sweep', 'Light sweep', 'Light',
    `float p = dot(uv - 0.5, u_dir) + 0.5 + dot(uv - 0.5, u_dir.yx) * 0.25, d = p - mix(-0.35, 1.35, t), ga = min(1.0, hump(t) * 3.0); vec2 w = uv + u_dir * exp(-d * d * 90.0) * 0.07 * u_amount * ga;
     vec4 c = mix(toM(w), fromM(w), smoothstep(-0.02, 0.02, d)); float a = abs(d); vec3 l = vec3(1.0, 0.93, 0.8) * exp(-a * 55.0) * 1.3 + vec3(1.0, 0.62, 0.3) * exp(-a * 14.0) * 0.6 + vec3(0.4, 0.5, 1.0) * exp(-abs(d + 0.13) * 30.0) * 0.35; return lit(c, l * ga * (0.3 + 0.7 * u_amount));`, true),
  T('flare-burst', 'Flare burst', 'Light',
    `float h = hump(t), m = smoothstep(0.42, 0.58, t), jit = hash(gl_FragCoord.xy); h *= h; vec4 a = vec4(0.0); vec3 st = vec3(0.0); for (int i = 0; i < 24; i++) { float f = (float(i) + jit) / 24.0; vec2 w = (uv - 0.5) * (1.0 - f * 0.45 * h * u_amount) + 0.5; a += mix(fromM(w), toM(w), m);
       vec2 v = mir(uv + vec2((f - 0.5) * 1.1, 0.0)); vec3 b = mix(from(v), to(v), m).rgb; st += b * smoothstep(0.45, 1.0, lum(b)) * (1.0 - abs(f * 2.0 - 1.0)); } a /= 24.0;
     vec2 q = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0); vec3 l = a.rgb * h * 0.7 + st / 12.0 * vec3(0.35, 0.6, 1.0) * h * 1.6 + vec3(1.0, 0.92, 0.8) * exp(-dot(q, q) * 5.0) * h * h * 0.9 + vec3(0.4, 0.65, 1.0) * exp(-abs(q.y) * 38.0) * h * h * 0.8; return lit(a, l * u_amount);`),
  T('dream-glow', 'Dream glow', 'Light',
    `float h = hump(t); vec4 a = vec4(0.0); vec3 g = vec3(0.0); for (int i = 0; i < 40; i++) { float f = float(i) + 0.5, q = sqrt(f / 40.0), n = f * 2.39996; vec2 o = vec2(cos(n), sin(n) * u_res.x / u_res.y) * q; vec2 w = mir(uv + o * 0.075 * h); vec4 b = mix(from(w), to(w), t); g += b.rgb * smoothstep(0.2, 0.9, lum(b.rgb)); w = mir(uv + o * 0.012 * h); a += mix(from(w), to(w), t); }
     return lit(a / 40.0, g / 40.0 * vec3(1.15, 1.0, 0.95) * h * 1.5 * u_amount);`),

  // Reveal
  T('aperture', 'Camera shutter', 'Reveal',
    `${ASPECT} vec2 q = (uv - 0.5) * k; float shut = smoothstep(0.0, 0.46, t) * (1.0 - smoothstep(0.54, 1.0, t)), w = 0.897598, len = length(q), an = atan(q.y, q.x) + shut * 1.6 * u_amount, d = cos(floor(0.5 + an / w) * w - an) * len, r = length(k) * 0.57 * (1.0 - shut) - 0.004 * step(0.99, shut);
     vec4 c = t < 0.5 ? from(uv) : to(uv); float px = 1.5 / u_res.y, f = fract(an / w + 0.5 + (len - r) * 0.9); vec3 bl = vec3(0.035, 0.037, 0.045) + vec3(0.13, 0.135, 0.15) * f * f + 0.12 * smoothstep(0.015, 0.0, abs(d - r)); return mix(c, vec4(bl, 1.0), smoothstep(-px, px, d - r));`),
  T('strips', 'Staggered strips', 'Reveal',
    `float n = 7.0, y = dot(uv, abs(u_dir.yx)), i = floor(y * n), q = ${late('(i + 0.5) / n', 0.8)}; q = 1.0 - pow(1.0 - q, 3.0); float p = dot(uv - 0.5, u_dir) - (q - 1.0) - 0.5; if (p < 0.0) return to(uv - u_dir * (q - 1.0));
     vec4 c = from(uv - u_dir * q * 0.35 * u_amount); return vec4(c.rgb * (1.0 - 0.4 * q) * (1.0 - 0.55 * exp(-p * 16.0) * min(1.0, q * 6.0)), c.a);`, true),
  T('hex-wave', 'Hexagon wave', 'Reveal',
    `${ASPECT} vec2 p = (uv - 0.5) * k * 9.0, r = vec2(1.0, 1.7320508), h2 = r * 0.5, a = mod(p, r) - h2, b = mod(p - h2, r) - h2, g = dot(a, a) < dot(b, b) ? a : b, id = p - g; float hx = max(dot(abs(g), vec2(0.5, 0.8660254)), abs(g.x)), d = clamp(length(id) / (length(k) * 4.5), 0.0, 1.0), q = ${late('d', 1.0)}, e = hx - q * 0.53;
     vec4 c = mix(to(uv + g / 9.0 / k * (q - 1.0) * 0.5), from(uv), smoothstep(-0.02, 0.02, e)); float rim = exp(-abs(e) * 22.0) * sin(q * 3.14159); return lit(c, vec3(0.45, 0.75, 1.0) * rim * u_amount);`),
  T('shatter', 'Shattered glass', 'Reveal',
    `${ASPECT} vec2 p = uv * k * 6.0, c0 = floor(p), id = vec2(0.0); float f1 = 9.0, f2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = c0 + vec2(x, y), o = g + 0.1 + 0.8 * vec2(hash(g + 11.0), hash(g + 37.0)); float d = distance(p, o); if (d < f1) { f2 = f1; f1 = d; id = g; } else f2 = min(f2, d); }
     float far = clamp(length(((id + 0.5) / 6.0 / k - 0.5) * k) / (0.5 * length(k)), 0.0, 1.0) * 0.7 + hash(id + 5.0) * 0.3, q = ${late('far', 0.9)}; vec2 dr = (vec2(hash(id + 3.0), hash(id + 8.0)) - 0.5); vec2 w = uv + dr * (0.05 * min(1.0, t * 5.0) + 0.45 * q * q) * u_amount + vec2(0.0, 0.35 * q * q);
     float ed = f2 - f1 - q * 1.5; if (ed < 0.0 && q > 0.0) return to(uv); vec4 a = fromM(w); float rim = exp(-ed * 16.0) * min(1.0, hump(t) * 4.0); return lit(vec4(a.rgb * (1.0 - 0.3 * q), a.a), vec3(0.75, 0.88, 1.0) * (rim * 0.75 + max(0.0, dr.x) * 0.35 * min(1.0, t * 5.0)) * a.a);`),

  // Liquid
  T('liquid-morph', 'Liquid morph', 'Liquid',
    `${ASPECT} float h = hump(t); vec2 p = uv * k * 2.6; float n = fbm(p + t * 0.8), m = fbm(p + 7.3 - t * 0.6); vec2 o = (vec2(n, m) - 0.5) * 0.85 * h * u_amount; float x = smoothstep(0.25, 0.75, t + (n - 0.5) * 0.8 * h); vec2 a = uv + o, b = uv - o * 0.8;
     vec4 g = mix(fromM(a), toM(b), x); float r = mix(fromM(a + o * 0.07), toM(b + o * 0.07), x).r, bl = mix(fromM(a - o * 0.07), toM(b - o * 0.07), x).b; return vec4(min(vec3(r, g.g, bl), vec3(g.a)), g.a);`),
  T('ink-bleed', 'Ink bleed', 'Liquid',
    `${ASPECT} vec2 q = (uv - 0.5) * k; float v = length(q) / (0.5 * length(k)) * 0.62 + fbm(q * 4.0 + 3.0) * 0.3 + fbm(q * 13.0) * 0.12, e = v - mix(-0.1, 1.15, t), ga = min(1.0, hump(t) * 4.0); vec4 c = mix(to(uv), from(uv), smoothstep(-0.05, 0.01, e)); return vec4(c.rgb * (1.0 - 0.92 * exp(-abs(e - 0.01) * mix(60.0, 18.0, u_amount)) * ga), c.a);`),
  T('smoke-reveal', 'Smoke reveal', 'Liquid',
    `${ASPECT} float h = hump(t); vec2 p = uv * k * 2.2; float w = fbm(p + vec2(0.0, -t * 1.2)), n = fbm(p + 2.2 * w + vec2(t * 0.5, -t)); vec2 o = (vec2(w, n) - 0.5) * 0.22 * h * u_amount; float x = smoothstep(-0.16, 0.16, mix(-0.2, 1.2, t) - n * 0.9 - 0.05), sm = 4.0 * x * (1.0 - x) * h;
     vec4 c = mix(fromM(uv + o), toM(uv - o), x); return vec4(mix(c.rgb, vec3(0.62, 0.64, 0.68) * (0.45 + n) * c.a, sm * 0.6 * u_amount), c.a);`),
  T('fluted-glass', 'Fluted glass', 'Liquid',
    `vec2 x = abs(u_dir); float h = smoothstep(0.0, 1.0, hump(t)), n = 16.0, p = dot(uv, x) * n, f = fract(p) - 0.5; float d = dot(uv - 0.5, -u_dir) + 0.5, m = smoothstep(0.0, 1.0, ${late('d', 0.6)}); vec4 a = vec4(0.0);
     for (int i = 0; i < 12; i++) { float j = float(i) / 11.0 - 0.5; vec2 w = uv + x * (f * 0.42 + j * 0.05) * h * u_amount; a += mix(fromM(w), toM(w), m); } a /= 12.0; return lit(vec4(a.rgb * (1.0 - 0.3 * h * smoothstep(0.3, 0.5, f)), a.a), vec3(0.2) * h * smoothstep(-0.36, -0.5, f) * a.a);`, true),
  T('depth-melt', 'Depth melt', 'Liquid',
    `float a = lum(from(uv).rgb), b = lum(to(uv).rgb), g = 0.55 * u_amount; vec4 acc = vec4(0.0); for (int i = 0; i < 10; i++) { float j = 0.75 + float(i) / 18.0; acc += mix(fromM(uv - u_dir * (0.25 + b) * t * g * j), toM(uv + u_dir * (0.25 + a) * (1.0 - t) * g * j), smoothstep(0.15, 0.85, t)); } return acc / 10.0;`, true),

  // Glitch
  T('signal-loss', 'Signal loss', 'Glitch',
    `float h = hump(t) * u_amount, k = floor(t * 18.0), rw = floor(uv.y * 90.0), tear = (hash(vec2(floor(uv.y * 9.0), k)) - 0.5) * step(0.45, hash(vec2(floor(uv.y * 9.0), k + 4.0))); vec2 w = uv + vec2(tear * 0.5 * h + (hash(vec2(rw, k)) - 0.5) * 0.05 * h, h * h * 0.2 * sin(k * 2.0)), c = vec2(0.03 * h, 0.0);
     float x = step(hash(vec2(floor(uv.y * 6.0), k + 9.0)) * 0.6 + 0.2, t); vec4 g = mix(fromM(w), toM(w), x); vec3 o = vec3(mix(fromM(w + c), toM(w + c), x).r, g.g, mix(fromM(w - c), toM(w - c), x).b); float n = hash(floor(uv * vec2(320.0, 180.0)) + k * 13.0);
     o = mix(o, vec3(n), smoothstep(0.75, 1.0, h) * 0.55 + step(0.965, hash(vec2(rw, k + 2.0))) * h * 0.6); o *= 1.0 - 0.25 * h * step(0.5, fract(uv.y * 135.0)); return vec4(min(o, vec3(g.a)), g.a);`),
  T('pixel-stretch', 'Pixel stretch', 'Glitch',
    `vec2 x = abs(u_dir); float g = u_dir.x + u_dir.y, p = dot(uv, x), y = dot(uv, 1.0 - x); if (g > 0.0) p = 1.0 - p; float e = abs(t * 2.0 - 1.0); e = 1.0 - pow(1.0 - e, 2.0); float ln = e * 1.02 + (noise2(vec2(y * 14.0, 2.0)) - 0.5) * 0.35 * (1.0 - e) * u_amount; float q = clamp(min(p, ln), 0.001, 0.999); if (g > 0.0) q = 1.0 - q; vec2 w = x * q + (1.0 - x) * uv;
     vec4 c = mix(from(w), to(w), smoothstep(0.4, 0.6, t)); return vec4(c.rgb * (1.0 - 0.25 * smoothstep(0.0, 0.8, p - ln)), c.a);`, true),
  T('data-drift', 'Data drift', 'Glitch',
    `vec2 n = vec2(32.0, 32.0 * u_res.y / u_res.x), b = floor(uv * n), m = (b + 0.5) / n; vec3 a = from(m).rgb, z = to(m).rgb; float h = hump(t); vec2 v = (vec2(a.r - z.b, a.g - z.r) + (vec2(hash(floor(b / 3.0)), hash(floor(b / 3.0) + 9.0)) - 0.5) * 0.8) * 0.4 * u_amount;
     float x = step(hash(floor(b / 2.0) + 21.0) * 0.55 + 0.35 * noise2(b * 0.16) + 0.06, t); vec2 w = x > 0.5 ? uv - v * h * (1.0 - t) : uv + v * t; vec4 c = x > 0.5 ? toM(w) : fromM(w); return t >= 1.0 ? to(uv) : c;`),
];
