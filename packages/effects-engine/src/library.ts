import { newId, type EffectInstance } from '@ove/shared-types';
import { filterEffects } from './filters';
import { color, fx, P, type EffectDef } from './define';
import { PREMIUM_EFFECTS } from './premium';

export const EFFECTS: readonly EffectDef[] = [
  color('cinematic', 'Cinematic color', 'Cinematic',
    `c = mix(vec3(l), c, 0.88); c = c * c * (3.0 - 2.0 * c) * 0.6 + c * 0.4; c += vec3(-0.015, 0.0, 0.03) * (1.0 - l) + vec3(0.03, 0.015, -0.02) * l;`),
  color('film-look', 'Film look', 'Cinematic',
    `c = pow(c, vec3(0.95, 1.0, 1.05)); c = 0.04 + c * 0.92; c = mix(vec3(lum(c)), c, 0.85); c += (hash(uv * u_res + u_seed) - 0.5) * 0.05;`, [], true),
  color('teal-orange', 'Teal and orange', 'Cinematic',
    `vec3 t = vec3(0.0, 0.42, 0.48), o = vec3(1.0, 0.62, 0.34); vec3 g = mix(t, o, smoothstep(0.2, 0.8, l)); c = mix(c, c * 0.6 + g * l * 0.75, 0.6); c = (c - 0.5) * 1.1 + 0.5;`),
  color('dramatic', 'Dramatic lighting', 'Cinematic',
    `c = (c - 0.5) * (1.0 + p_contrast) + 0.47; c = mix(vec3(lum(c)), c, 0.75); c *= 1.0 - 0.55 * smoothstep(0.25, 0.85, length(uv - 0.5));`, [P('contrast', 'Contrast', 0, 1, 0.45)]),
  color('sepia', 'Sepia', 'Vintage', `c = vec3(dot(c, vec3(.393, .769, .189)), dot(c, vec3(.349, .686, .168)), dot(c, vec3(.272, .534, .131)));`),
  color('retro', 'Retro', 'Vintage', `c = mix(vec3(l), c, 0.7); c = c * vec3(1.05, 0.95, 0.8) + vec3(0.07, 0.03, 0.08); c = 0.06 + c * 0.88;`),
  color('old-film', 'Old film', 'Vintage',
    `float fl = 0.92 + 0.12 * hash(vec2(u_seed, 1.0)); c = vec3(l) * vec3(1.08, 0.98, 0.82) * fl; c += (hash(uv * u_res + u_seed) - 0.5) * 0.18;
     float x = hash(vec2(floor(u_time * 8.0), 3.0)); c += smoothstep(1.5 / u_res.x, 0.0, abs(uv.x - x)) * 0.35; c *= 1.0 - 0.7 * smoothstep(0.4, 0.8, length(uv - 0.5));`, [], true),
  color('grain', 'Film grain', 'Vintage', `c += (hash(floor(uv * u_res / p_size) + u_seed) - 0.5) * p_amount;`, [P('amount', 'Amount', 0, 1, 0.25), P('size', 'Size', 1, 6, 1.5, 0.1)], true),
  color('scratches', 'Scratches', 'Vintage',
    `for (int i = 0; i < 5; i++) { float fi = float(i), k = floor(u_time * 10.0); if (hash(vec2(k, fi)) < p_density) { float x = hash(vec2(k * 1.7, fi + 9.0)) + sin(uv.y * 6.0 + fi) * 0.002; c += smoothstep(1.4 / u_res.x, 0.0, abs(uv.x - x)) * 0.6; } }`,
    [P('density', 'Density', 0, 1, 0.5)], true),
  color('adjust', 'Color correction', 'Color',
    `c *= pow(2.0, p_exposure); c += p_brightness; c = (c - 0.5) * (1.0 + p_contrast) + 0.5;
     c += vec3(p_temperature, p_tint * -0.5, -p_temperature) * 0.2 + vec3(p_tint, 0.0, p_tint) * 0.05;
     float n = lum(clamp(c, 0.0, 1.0)); c += p_highlights * 0.35 * smoothstep(0.45, 1.0, n) + p_shadows * 0.35 * (1.0 - smoothstep(0.0, 0.55, n));
     c = mix(vec3(lum(c)), c, 1.0 + p_saturation);`,
    [P('brightness', 'Brightness', -0.5, 0.5, 0), P('contrast', 'Contrast', -1, 1, 0), P('exposure', 'Exposure', -3, 3, 0), P('saturation', 'Saturation', -1, 1, 0),
      P('temperature', 'Temperature', -1, 1, 0), P('tint', 'Tint', -1, 1, 0), P('highlights', 'Highlights', -1, 1, 0), P('shadows', 'Shadows', -1, 1, 0)]),
  color('black-white', 'Black and white', 'Color', `c = vec3(l);`),
  color('lut', 'LUT', 'Color', `if (u_lutSize > 1.0) c = texture(u_lut, clamp(c, 0.0, 1.0) * ((u_lutSize - 1.0) / u_lutSize) + 0.5 / u_lutSize).rgb;`),
  fx('gaussian-blur', 'Gaussian blur', 'Blur',
    `vec2 d = (u_pass == 0 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) / u_res; float r = p_radius * u_intensity * u_res.y / 1080.0; if (r < 0.25) return tex(uv);
     float sg = r * 0.5; vec4 a = vec4(0.0); float w = 0.0; for (int i = -16; i <= 16; i++) { float o = float(i) / 16.0 * r; float g = exp(-o * o / (2.0 * sg * sg)); a += tex(uv + d * o) * g; w += g; } return a / w;`,
    [P('radius', 'Radius', 0, 60, 16, 0.5)], { passes: 2 }),
  fx('motion-blur', 'Motion blur', 'Blur',
    `vec2 v = u_velocity * p_shutter * u_intensity; if (length(v * u_res) < 0.5) return tex(uv); vec4 a = vec4(0.0); for (int i = 0; i < 24; i++) a += tex(uv + v * (float(i) / 23.0 - 0.5)); return a / 24.0;`,
    [P('shutter', 'Shutter', 0, 4, 1)]),
  fx('directional-blur', 'Directional blur', 'Blur',
    `float t = radians(p_angle); vec2 v = vec2(cos(t), sin(t)) * p_length * u_intensity * (u_res.y / 1080.0) / u_res; vec4 a = vec4(0.0); for (int i = 0; i < 32; i++) a += tex(uv + v * (float(i) / 31.0 - 0.5)); return a / 32.0;`,
    [P('length', 'Length', 0, 200, 50, 1), P('angle', 'Angle', 0, 360, 0, 1)]),
  fx('radial-blur', 'Radial blur', 'Blur',
    `vec2 o = vec2(p_x, p_y); vec4 a = vec4(0.0); for (int i = 0; i < 32; i++) a += tex(o + (uv - o) * (1.0 - p_amount * u_intensity * float(i) / 31.0)); return a / 32.0;`,
    [P('amount', 'Amount', 0, 0.6, 0.15), P('x', 'Center X', 0, 1, 0.5), P('y', 'Center Y', 0, 1, 0.5)]),
  ...(['glow', 'bloom'] as const).map((type) =>
    fx(type, type === 'glow' ? 'Glow' : 'Bloom', 'Light',
      `vec4 s = tex(uv); vec4 a = vec4(0.0); float w = 0.0; float r = p_radius * u_res.y / 1080.0;
       for (int i = 0; i < 48; i++) { float fi = float(i) + 0.5; float q = sqrt(fi / 48.0), t = fi * 2.39996; vec4 b = tex(uv + vec2(cos(t), sin(t)) * q * r / u_res); float g = exp(-q * q * 2.0); a += b * g * smoothstep(p_threshold, 1.0, lum(b.rgb)); w += g; }
       vec3 g = a.rgb / w * p_strength * u_intensity; vec3 c = ${type === 'glow' ? '1.0 - (1.0 - s.rgb) * (1.0 - min(g, 1.0))' : 's.rgb + g'}; float al = clamp(max(s.a, lum(g)), 0.0, 1.0); return vec4(min(c, al), al);`,
      [P('radius', 'Radius', 1, 150, type === 'glow' ? 40 : 90, 1), P('threshold', 'Threshold', 0, 0.95, type === 'glow' ? 0.2 : 0.6), P('strength', 'Strength', 0, 4, type === 'glow' ? 1 : 2)])),
  color('light-leak', 'Light leak', 'Light',
    `vec2 q = uv - vec2(0.5 + 0.6 * sin(u_time * p_speed), 0.2 + 0.3 * cos(u_time * p_speed * 0.7)); vec3 k = vec3(1.0, 0.45, 0.15) * exp(-dot(q, q) * 5.0) + vec3(0.9, 0.15, 0.4) * exp(-dot(q + 0.25, q + 0.25) * 8.0) * 0.6; c = 1.0 - (1.0 - c) * (1.0 - min(k, 1.0));`,
    [P('speed', 'Speed', 0, 3, 0.7)], true),
  color('vignette', 'Vignette', 'Light', `c *= 1.0 - p_amount * smoothstep(p_size, p_size + 0.45, length((uv - 0.5) * vec2(1.0, 1.0)) );`, [P('amount', 'Amount', 0, 1, 0.8), P('size', 'Size', 0, 0.7, 0.3)]),
  fx('rgb-split', 'RGB split', 'Glitch',
    `float t = radians(p_angle); vec2 o = vec2(cos(t), sin(t)) * p_amount * u_intensity; vec4 a = tex(uv + o), b = tex(uv), d = tex(uv - o); return vec4(a.r, b.g, d.b, max(b.a, max(a.a, d.a)));`,
    [P('amount', 'Amount', 0, 0.06, 0.012, 0.001), P('angle', 'Angle', 0, 360, 0, 1)]),
  fx('chromatic-aberration', 'Chromatic aberration', 'Glitch',
    `vec2 q = uv - 0.5; float k = dot(q, q) * p_amount * u_intensity; vec4 a = tex(uv + q * k), b = tex(uv), d = tex(uv - q * k); return vec4(a.r, b.g, d.b, max(b.a, max(a.a, d.a)));`,
    [P('amount', 'Amount', 0, 0.4, 0.1)]),
  fx('digital-distortion', 'Digital distortion', 'Glitch',
    `float k = floor(u_time * p_speed); float band = floor(uv.y * 24.0); float h = hash(vec2(band, k)); float o = h > 0.72 ? (hash(vec2(band, k + 7.0)) - 0.5) * p_amount * u_intensity : 0.0; vec2 w = vec2(uv.x + o, uv.y); vec4 a = tex(w + vec2(o * 0.15, 0.0)), b = tex(w); return vec4(a.r, b.g, b.b, max(a.a, b.a));`,
    [P('amount', 'Amount', 0, 1, 0.3), P('speed', 'Speed', 1, 30, 12, 1)], { animated: true }),
  fx('pixel-glitch', 'Pixel glitch', 'Glitch',
    `float k = floor(u_time * p_speed); vec2 cell = floor(uv * u_res / (p_size * u_res.y / 1080.0)); vec2 big = floor(cell / 4.0); if (hash(big + k) > p_amount * u_intensity) return tex(uv); vec2 q = (cell + 0.5) * (p_size * u_res.y / 1080.0) / u_res; return tex(q + (vec2(hash(big + k + 1.0), hash(big + k + 2.0)) - 0.5) * 0.08);`,
    [P('amount', 'Amount', 0, 1, 0.3), P('size', 'Block size', 4, 80, 20, 1), P('speed', 'Speed', 1, 30, 10, 1)], { animated: true }),
  fx('sharpen', 'Sharpen', 'Detail',
    `vec2 d = 1.0 / u_res; vec4 s = tex(uv); vec4 b = (tex(uv + vec2(d.x, 0.0)) + tex(uv - vec2(d.x, 0.0)) + tex(uv + vec2(0.0, d.y)) + tex(uv - vec2(0.0, d.y))) * 0.25; return vec4(clamp(s.rgb + (s.rgb - b.rgb) * p_amount * u_intensity, 0.0, s.a), s.a);`,
    [P('amount', 'Amount', 0, 4, 1)]),
  color('vhs', 'Worn tape', 'Vintage',
    `float j = (hash(vec2(floor(uv.y * 90.0), floor(u_time * 12.0))) - 0.5) * 0.006; float o = 0.004 * p_bleed; c = vec3(un(tex(uv + vec2(j + o, 0.0))).r, un(tex(uv + vec2(j, 0.0))).g, un(tex(uv + vec2(j - o, 0.0))).b);
     c = mix(vec3(lum(c)), c, 0.8) * (0.93 + 0.07 * sin(uv.y * u_res.y * 1.6)); float b = smoothstep(0.04, 0.0, abs(fract(uv.y + u_time * 0.15) - 0.5)); c += b * 0.12 + (hash(uv * u_res + u_seed) - 0.5) * 0.1;`, [P('bleed', 'Color bleed', 0, 4, 1.5)], true),
  color('pixelate', 'Pixelate', 'Stylize', `vec2 b = vec2(p_size * u_res.y / 1080.0) / u_res; c = un(tex((floor(uv / b) + 0.5) * b));`, [P('size', 'Block size', 4, 120, 24, 1)]),
  color('posterize', 'Posterize', 'Stylize', `c = floor(c * p_levels + 0.5) / p_levels;`, [P('levels', 'Levels', 2, 12, 4, 1)]),
  color('halftone', 'Halftone dots', 'Stylize',
    `float z = p_size * u_res.y / 1080.0; vec2 q = mat2(0.866, -0.5, 0.5, 0.866) * (uv * u_res) / z; float d = length(fract(q) - 0.5); c = mix(c * 0.25, min(c * 1.25 + 0.1, 1.0), smoothstep(-0.08, 0.08, d - sqrt(1.0 - l) * 0.62));`, [P('size', 'Dot size', 4, 60, 14, 1)]),
  color('duotone', 'Duotone', 'Stylize',
    `vec3 a = 0.5 + 0.5 * cos(6.28318 * (p_dark + vec3(0.0, 0.33, 0.67))), b = 0.5 + 0.5 * cos(6.28318 * (p_light + vec3(0.0, 0.33, 0.67))); c = mix(a * 0.3, mix(b, vec3(1.0), 0.35), smoothstep(0.05, 0.95, l));`, [P('dark', 'Shadow hue', 0, 1, 0.3), P('light', 'Light hue', 0, 1, 0.95)]),
  color('invert', 'Negative', 'Stylize', `c = 1.0 - c;`),
  color('heat-map', 'Heat map', 'Stylize', `c = clamp(vec3(l * 3.0 - 1.0, 1.5 - abs(l - 0.6) * 4.0, max(1.0 - abs(l - 0.25) * 4.0, l * 5.0 - 4.0)), 0.0, 1.0);`),
  color('night-scope', 'Night scope', 'Stylize',
    `c = vec3(0.12, 1.0, 0.28) * pow(l, 0.7) + (hash(uv * u_res + u_seed) - 0.5) * 0.14; c *= 0.9 + 0.1 * sin(uv.y * u_res.y * 1.5); vec2 q = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0); c *= 1.0 - smoothstep(0.42, 0.6, length(q));`, [], true),
  color('neon-edges', 'Neon edges', 'Stylize',
    `vec2 d = p_width / u_res * u_res.y / 1080.0; d = max(d, 1.0 / u_res); vec3 gx = un(tex(uv + vec2(d.x, 0.0))) - un(tex(uv - vec2(d.x, 0.0))), gy = un(tex(uv + vec2(0.0, d.y))) - un(tex(uv - vec2(0.0, d.y)));
     float e = clamp(length(vec2(length(gx), length(gy))) * p_gain, 0.0, 1.0); c = c * 0.12 + e * (0.55 + 0.45 * cos(6.28318 * (uv.x * 0.6 + uv.y * 0.4 + u_time * 0.2 + vec3(0.0, 0.33, 0.67))));`, [P('width', 'Width', 1, 8, 2, 0.1), P('gain', 'Strength', 0.5, 6, 2.5, 0.1)], true),
  color('ink-sketch', 'Ink sketch', 'Stylize',
    `vec2 d = 1.5 / u_res; float gx = lum(un(tex(uv + vec2(d.x, 0.0)))) - lum(un(tex(uv - vec2(d.x, 0.0)))), gy = lum(un(tex(uv + vec2(0.0, d.y)))) - lum(un(tex(uv - vec2(0.0, d.y))));
     float h = step(l, 0.45) * step(0.6, fract((uv.x * u_res.x + uv.y * u_res.y) / 7.0)); c = vec3(0.96, 0.94, 0.89) * (1.0 - clamp(length(vec2(gx, gy)) * p_gain + h * 0.45, 0.0, 0.92));`, [P('gain', 'Line strength', 1, 12, 5, 0.1)]),
  fx('fisheye', 'Fisheye', 'Distort', `vec2 q = uv - 0.5; float r = dot(q, q) * 2.0; return tex(0.5 + q * mix(1.0, 0.55 + 0.45 * r, p_amount * u_intensity));`, [P('amount', 'Amount', 0, 1, 0.7)]),
  fx('ripple', 'Water ripple', 'Distort',
    `vec2 q = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0); float d = length(q) + 0.0001; return tex(uv + q / d * sin(d * p_waves - u_time * 6.0) * p_amount * u_intensity);`, [P('amount', 'Amount', 0, 0.06, 0.015, 0.001), P('waves', 'Waves', 5, 90, 35, 1)], { animated: true }),
  fx('swirl', 'Swirl', 'Distort',
    `vec2 k = vec2(u_res.x / u_res.y, 1.0), q = (uv - 0.5) * k; float t = p_amount * u_intensity * 4.0 * pow(1.0 - smoothstep(0.0, 0.6, length(q)), 2.0), a = cos(t), b = sin(t); return tex(mat2(a, -b, b, a) * q / k + 0.5);`, [P('amount', 'Amount', -1, 1, 0.5)]),
  color('mirror', 'Mirror', 'Distort', `return tex(vec2(0.5 - abs(uv.x - 0.5), uv.y));`),
  color('kaleidoscope', 'Kaleidoscope', 'Distort',
    `vec2 k = vec2(u_res.x / u_res.y, 1.0), q = (uv - 0.5) * k; float w = 6.28318 / p_sides, a = mod(atan(q.y, q.x) + u_time * p_speed, w); a = abs(a - w * 0.5); return tex(0.5 + vec2(cos(a), sin(a)) * length(q) / k);`, [P('sides', 'Sides', 3, 16, 6, 1), P('speed', 'Speed', 0, 2, 0.2)], true),
  color('split-screen', 'Repeat grid', 'Distort', `return tex(fract(uv * p_count));`, [P('count', 'Copies per side', 2, 6, 2, 1)]),
  fx('camera-shake', 'Camera shake', 'Motion',
    `float t = u_time * p_speed; vec2 o = vec2(sin(t * 7.3 + 1.0) + sin(t * 12.7), cos(t * 8.9) + sin(t * 15.1 + 2.0)) * 0.5 * p_amount * u_intensity; return tex((uv - 0.5) * (1.0 - 2.0 * p_amount * u_intensity) + 0.5 + o);`, [P('amount', 'Amount', 0, 0.08, 0.02, 0.001), P('speed', 'Speed', 0.2, 5, 1.5)], { animated: true }),
  fx('zoom-pulse', 'Zoom pulse', 'Motion', `float k = pow(1.0 - fract(u_time * p_bpm / 60.0), 3.0); return tex((uv - 0.5) * (1.0 - p_amount * u_intensity * (0.15 + 0.85 * k)) + 0.5);`, [P('amount', 'Amount', 0, 0.6, 0.18), P('bpm', 'Beats per minute', 30, 200, 120, 1)], { animated: true }),
  color('rainbow-wash', 'Rainbow wash', 'Overlay', `vec3 k = 0.5 + 0.5 * cos(6.28318 * (uv.x * 0.7 + uv.y * 0.5 - u_time * p_speed + vec3(0.0, 0.33, 0.67))); c = mix(c, 1.0 - (1.0 - c) * (1.0 - k * 0.7), 0.7);`, [P('speed', 'Speed', 0, 2, 0.25)], true),
  color('snowfall', 'Snowfall', 'Overlay',
    `for (int i = 0; i < 5; i++) { float n = float(i), z = 6.0 + n * 5.0; vec2 q = uv * vec2(u_res.x / u_res.y, 1.0) * z; q.y += u_time * (1.2 + n * 0.4) * p_speed; q.x += sin(u_time * 0.8 + n * 2.0) * 0.4; vec2 g = floor(q); float h = hash(g + n * 17.0);
     if (h < p_density) { vec2 o = vec2(hash(g + 3.1), hash(g + 7.7)) * 0.6 + 0.2; c += smoothstep(0.16, 0.02, length(fract(q) - o)) * (0.9 - n * 0.12); } }`, [P('density', 'Density', 0, 1, 0.55), P('speed', 'Speed', 0, 4, 1)], true),
  color('rainfall', 'Rainfall', 'Overlay',
    `for (int i = 0; i < 3; i++) { float n = float(i); vec2 q = uv * vec2(u_res.x / u_res.y, 1.0); q.x += q.y * 0.12; q *= vec2(45.0 + n * 25.0, 2.5 + n); float k = hash(vec2(floor(q.x), n)); q.y += u_time * (6.0 + k * 4.0) + k * 10.0;
     if (hash(floor(q) + n * 9.0) < p_density) c += smoothstep(0.35, 0.0, abs(fract(q.x) - 0.5)) * smoothstep(0.0, 0.5, fract(q.y)) * smoothstep(1.0, 0.8, fract(q.y)) * 0.32; } c *= vec3(0.93, 0.97, 1.03);`, [P('density', 'Density', 0, 1, 0.45)], true),
  color('drifting-lights', 'Drifting lights', 'Overlay',
    `for (int i = 0; i < 14; i++) { float n = float(i), r = 0.03 + 0.07 * hash(vec2(n, 2.0)); vec2 o = fract(vec2(hash(vec2(n, 5.0)), hash(vec2(n, 8.0))) + u_time * p_speed * vec2(0.02, 0.04) * (0.5 + hash(vec2(n, 1.0)))) * 1.2 - 0.1;
     float d = length((uv - o) * vec2(u_res.x / u_res.y, 1.0)); vec3 k = mix(vec3(1.0, 0.7, 0.35), vec3(0.6, 0.75, 1.0), hash(vec2(n, 4.0))); c += k * (smoothstep(r, r * 0.85, d) * 0.2 + smoothstep(r * 0.15, 0.0, abs(d - r * 0.9)) * 0.1); }`, [P('speed', 'Speed', 0, 4, 1)], true),
  color('twinkles', 'Twinkles', 'Overlay',
    `vec2 q = uv * vec2(u_res.x / u_res.y, 1.0) * p_count, g = floor(q), o = fract(q) - 0.5; o -= (vec2(hash(g), hash(g + 5.0)) - 0.5) * 0.5; float tw = pow(0.5 + 0.5 * sin(u_time * 4.0 + hash(g + 9.0) * 6.28), 3.0) * step(0.45, hash(g + 2.0));
     c += (0.012 / (abs(o.x) + 0.02) * smoothstep(0.25, 0.0, abs(o.y) + abs(o.x) * 0.5) * smoothstep(0.03, 0.0, abs(o.y)) + 0.012 / (abs(o.y) + 0.02) * smoothstep(0.25, 0.0, abs(o.x) + abs(o.y) * 0.5) * smoothstep(0.03, 0.0, abs(o.x)) + smoothstep(0.07, 0.0, length(o))) * tw * vec3(1.0, 0.95, 0.8);`, [P('count', 'Count', 3, 20, 8, 1)], true),
  color('color-wheels', 'Lift, gamma, gain', 'Color',
    `vec3 li = vec3(p_liftR, p_liftG, p_liftB), ga = vec3(p_gammaR, p_gammaG, p_gammaB), gn = vec3(p_gainR, p_gainG, p_gainB); c = clamp(c * (1.0 + gn) + li * 0.4 * (1.0 - c), 0.0, 1.0); c = pow(c, exp2(-ga));`,
    (['lift', 'gamma', 'gain'] as const).flatMap((k) => (['R', 'G', 'B'] as const).map((ch) => P(k + ch, `${{ lift: 'Shadows', gamma: 'Midtones', gain: 'Highlights' }[k]} ${{ R: 'red', G: 'green', B: 'blue' }[ch]}`, -1, 1, 0)))),
  color('tone-curve', 'Tone curve', 'Color',
    `float y[5] = float[5](p_blacks, 0.25 + p_darks, 0.5 + p_mids, 0.75 + p_lights, 1.0 + p_whites); for (int k = 0; k < 3; k++) { float x = clamp(c[k], 0.0, 1.0) * 4.0; int i = int(min(floor(x), 3.0)); float f = x - float(i);
     float m0 = i > 0 ? (y[i + 1] - y[i - 1]) * 0.5 : y[1] - y[0], m1 = i < 3 ? (y[i + 2] - y[i]) * 0.5 : y[4] - y[3], q = f * f, r = q * f; c[k] = (2.0 * r - 3.0 * q + 1.0) * y[i] + (r - 2.0 * q + f) * m0 + (3.0 * q - 2.0 * r) * y[i + 1] + (r - q) * m1; }`,
    [P('blacks', 'Blacks', -0.25, 0.25, 0), P('darks', 'Darks', -0.25, 0.25, 0), P('mids', 'Mids', -0.25, 0.25, 0), P('lights', 'Lights', -0.25, 0.25, 0), P('whites', 'Whites', -0.25, 0.25, 0)]),
  color('vibrance', 'Vibrance', 'Color', `float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)); c = mix(vec3(l), c, 1.0 + p_amount * (1.0 - (hi - lo)));`, [P('amount', 'Amount', -1, 2, 0.8)]),
  fx('luma-key', 'Brightness key', 'Key', `vec4 s = tex(uv); float l = lum(un(s)), k = smoothstep(p_threshold - p_softness, p_threshold + p_softness + 0.001, l); return s * (p_bright > 0.5 ? 1.0 - k : k);`,
    [P('threshold', 'Threshold', 0, 1, 0.2), P('softness', 'Softness', 0, 0.5, 0.08), P('bright', 'Remove bright instead of dark', 0, 1, 0, 1)], { mix: true }),
  fx('unscreen', 'Lift off black', 'Key', `vec4 s = tex(uv); vec3 c = un(s); float a = clamp((max(c.r, max(c.g, c.b)) - p_floor) / (1.0 - p_floor) * p_strength, 0.0, 1.0); return vec4(min(s.rgb, vec3(a * s.a)), a * s.a);`,
    [P('floor', 'Black level', 0, 0.5, 0.04), P('strength', 'Strength', 0.5, 4, 1.2)], { mix: true }),
  color('soft-border', 'Blurred border', 'Blur',
    `vec2 e = abs(uv - 0.5) * 2.0; float ins = 1.0 - p_size; float k = smoothstep(ins - 0.004, ins + 0.004, max(e.x, e.y)); vec3 a = vec3(0.0); float w = 0.0;
     for (int i = 0; i < 64; i++) { float n = float(i) + 0.5, q = sqrt(n / 64.0), t = n * 2.39996, g = exp(-q * q * 2.0); a += un(tex((uv - 0.5) * 0.9 + 0.5 + vec2(cos(t), sin(t) * u_res.x / u_res.y) * q * p_blur)) * g; w += g; } c = mix(c, a / w * (1.0 - p_shade), k);`,
    [P('size', 'Border size', 0.05, 0.6, 0.22), P('blur', 'Blur', 0.005, 0.1, 0.04, 0.001), P('shade', 'Darken', 0, 0.8, 0.25)]),
  color('film-halo', 'Film halo', 'Light',
    `vec3 a = vec3(0.0); float w = 0.0; for (int i = 0; i < 48; i++) { float n = float(i) + 0.5, q = sqrt(n / 48.0), t = n * 2.39996, g = 1.0 - q * 0.7; a += smoothstep(p_threshold, 1.0, lum(un(tex(uv + vec2(cos(t), sin(t)) * q * p_radius * u_res.y / 1080.0 / u_res)))) * g; w += g; }
     vec3 h = a / w * mix(vec3(1.0, 0.28, 0.08), vec3(0.25, 0.5, 1.0), p_cool) * p_strength; c = 1.0 - (1.0 - c) * (1.0 - min(h * (1.0 - 0.6 * l), 1.0));`,
    [P('threshold', 'Threshold', 0, 0.95, 0.55), P('radius', 'Radius', 4, 120, 45, 1), P('strength', 'Strength', 0, 3, 1.1), P('cool', 'Cool tint', 0, 1, 0)]),
  color('sun-flare', 'Sun flare', 'Light',
    `float ar = u_res.x / u_res.y; vec2 k = vec2(ar, 1.0), o = vec2(p_x, p_y), q = (uv - o) * k; float d = length(q), an = atan(q.y, q.x); vec3 wm = mix(vec3(0.75, 0.87, 1.0), vec3(1.0, 0.75, 0.42), p_warmth);
     vec3 h = wm * (0.055 / (d + 0.05) + exp(-d * 5.0) * 0.35 * (0.7 + 0.3 * sin(an * 9.0) * sin(an * 5.0 + 1.0))); vec2 ax = vec2(0.5) - o;
     for (int i = 0; i < 5; i++) { float n = float(i), r = 0.03 + 0.045 * hash(vec2(n, 3.0)); vec2 g = (uv - o - ax * (0.6 + n * 0.42)) * k; h += (0.5 + 0.5 * cos(6.28318 * (n * 0.21 + vec3(0.0, 0.33, 0.67)))) * smoothstep(r, r * 0.75, length(g)) * 0.13; } c = 1.0 - (1.0 - c) * (1.0 - min(h * p_strength, 1.0));`,
    [P('x', 'Position X', 0, 1, 0.78), P('y', 'Position Y', 0, 1, 0.8), P('strength', 'Strength', 0, 2, 1), P('warmth', 'Warmth', 0, 1, 0.7)]),
  color('tube-tv', 'Tube television', 'Vintage',
    `vec2 q = uv * 2.0 - 1.0; q *= 1.0 + p_curve * 0.25 * q.yx * q.yx; vec2 w = q * 0.5 + 0.5; vec2 m = smoothstep(vec2(0.0), vec2(0.012), w) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - w); c = un(tex(w)); c = c * 1.18 + c * c * 0.15;
     float row = w.y * u_res.y / max(u_res.y / 270.0, 2.0); c *= 1.0 - p_lines * (0.5 + 0.5 * cos(row * 6.28318)); int col = int(mod(floor(uv.x * u_res.x / max(1.0, u_res.y / 1080.0)), 3.0)); vec3 mk = vec3(1.0 - p_mask); mk[col] = 1.0 + p_mask * 0.6; c *= mk * (0.97 + 0.03 * sin(u_time * 50.0)) * m.x * m.y;`,
    [P('curve', 'Curvature', 0, 1, 0.45), P('lines', 'Line strength', 0, 0.8, 0.3), P('mask', 'Color stripes', 0, 0.6, 0.18)], true),
  color('raster-lines', 'Raster lines', 'Vintage', `float r = fract(uv.y * p_count + u_time * p_roll); c *= 1.0 - p_strength * smoothstep(p_thick - 0.15, p_thick + 0.15, abs(r - 0.5) * 2.0);`,
    [P('count', 'Lines', 20, 500, 160, 1), P('thick', 'Gap', 0.1, 0.9, 0.5), P('strength', 'Strength', 0, 1, 0.5), P('roll', 'Roll', -5, 5, 0.5, 0.1)], true),
  color('tape-slip', 'Tape slip', 'Glitch',
    `float k = floor(u_time * 10.0), at = fract(u_time * 0.23 + hash(vec2(floor(u_time * 1.5), 2.0)) * 0.3), b = exp(-pow((uv.y - at) * 14.0, 2.0)); float o = (b * 0.09 + (hash(vec2(floor(uv.y * 160.0), k)) - 0.5) * (0.004 + b * 0.06)) * p_wear;
     c = vec3(un(tex(uv + vec2(o + 0.004 * p_wear, 0.0))).r, un(tex(uv + vec2(o, 0.0))).gb); float n = step(1.0 - b * 0.35 * p_noise, hash(vec2(floor(uv.x * 220.0), floor(uv.y * 300.0) + k * 7.0))); c = mix(c, vec3(0.9), n * 0.8); c = mix(vec3(lum(c)), c, 1.0 - b * 0.7);`,
    [P('wear', 'Wear', 0, 3, 1), P('noise', 'Noise', 0, 2, 1)], true),
  fx('liquid-warp', 'Liquid warp', 'Distort',
    `vec2 q = uv * vec2(u_res.x / u_res.y, 1.0) * p_scale; float t = u_time * p_speed; vec2 o = vec2(sin(q.y * 2.1 + t) + sin(q.x * 1.3 - q.y * 1.7 + t * 1.4), cos(q.x * 2.3 - t * 1.1) + sin(q.x * 1.9 + q.y * 1.1 + t * 0.7)) * 0.5; return tex(uv + o * p_amount * u_intensity);`,
    [P('amount', 'Amount', 0, 0.12, 0.03, 0.001), P('scale', 'Scale', 0.5, 12, 3, 0.1), P('speed', 'Speed', 0, 5, 1)], { animated: true }),
  color('mirror-quad', 'Four-way mirror', 'Distort', `return tex(0.5 - abs(uv - 0.5));`),
  color('mirror-floor', 'Reflection', 'Distort', `if (uv.y < p_line) { float d = p_line - uv.y; return tex(vec2(uv.x + sin(d * 90.0 - u_time * 3.0) * 0.004 * p_waves, p_line + d)) * (1.0 - d * 0.9); }`, [P('line', 'Water line', 0.1, 0.6, 0.35), P('waves', 'Waves', 0, 4, 1)], true),
  color('beat-flash', 'Beat flash', 'Beat', `float hit = exp(-fract((u_time - p_offset) * p_bpm / 60.0) * p_decay); c = 1.0 - (1.0 - c) * (1.0 - p_amount * hit);`, [P('amount', 'Brightness', 0, 1, 0.55), P('bpm', 'Beats per minute', 30, 240, 120, 1), P('offset', 'First beat (s)', 0, 2, 0), P('decay', 'Snap', 1, 12, 4, 0.1)], true),
  fx('beat-kick', 'Beat kick', 'Beat',
    `float hit = exp(-fract((u_time - p_offset) * p_bpm / 60.0) * p_decay); float n = floor((u_time - p_offset) * p_bpm / 60.0); vec2 o = (vec2(hash(vec2(n, 1.0)), hash(vec2(n, 2.0))) - 0.5) * p_amount * hit * u_intensity; float z = 1.0 - (0.06 + p_amount) * hit * u_intensity; vec4 a = vec4(0.0); for (int i = 0; i < 12; i++) a += tex((uv - 0.5) * (z + float(i) / 11.0 * 0.06 * hit * u_intensity) + 0.5 + o); return a / 12.0;`,
    [P('amount', 'Amount', 0, 0.2, 0.05, 0.001), P('bpm', 'Beats per minute', 30, 240, 120, 1), P('offset', 'First beat (s)', 0, 2, 0), P('decay', 'Snap', 1, 12, 4, 0.1)], { animated: true }),
  fx('beat-split', 'Beat color split', 'Beat', `float hit = exp(-fract((u_time - p_offset) * p_bpm / 60.0) * p_decay); vec2 q = (uv - 0.5) * p_amount * hit * u_intensity; vec4 a = tex(uv - q), b = tex(uv), d = tex(uv + q); return vec4(a.r, b.g, d.b, max(b.a, max(a.a, d.a)));`, [P('amount', 'Amount', 0, 0.4, 0.14), P('bpm', 'Beats per minute', 30, 240, 120, 1), P('offset', 'First beat (s)', 0, 2, 0), P('decay', 'Snap', 1, 12, 4, 0.1)], { animated: true }),
  color('beat-glow', 'Beat glow', 'Beat',
    `float hit = exp(-fract((u_time - p_offset) * p_bpm / 60.0) * p_decay); vec3 a = vec3(0.0); for (int i = 0; i < 40; i++) { float n = float(i) + 0.5, q = sqrt(n / 40.0), t = n * 2.39996; vec3 b = un(tex(uv + vec2(cos(t), sin(t)) * q * 70.0 * u_res.y / 1080.0 / u_res)); a += b * smoothstep(0.35, 1.0, lum(b)); } c = 1.0 - (1.0 - c) * (1.0 - min(a / 40.0 * p_amount * (0.2 + hit), 1.0));`, [P('amount', 'Amount', 0, 3, 1.3), P('bpm', 'Beats per minute', 30, 240, 120, 1), P('offset', 'First beat (s)', 0, 2, 0), P('decay', 'Snap', 1, 12, 4, 0.1)], true),
  color('strobe-light', 'Strobe light', 'Beat', `c = mix(c, vec3(p_bright), p_amount * step(0.5, fract(u_time * p_rate + 0.4)));`, [P('rate', 'Flashes per second', 0.5, 3, 2, 0.1), P('amount', 'Amount', 0, 1, 0.8), P('bright', 'Black to white', 0, 1, 1)], true),
  color('lamp-flicker', 'Lamp flicker', 'Beat', `float t = u_time * p_speed, i = floor(t); c *= 1.0 - p_amount * mix(hash(vec2(i, 4.0)), hash(vec2(i + 1.0, 4.0)), smoothstep(0.0, 1.0, fract(t)));`, [P('amount', 'Amount', 0, 1, 0.6), P('speed', 'Speed', 1, 24, 9, 0.5)], true),
  fx('spectral-shake', 'Spectral shake', 'Motion',
    `vec4 r = vec4(0.0); float al = 0.0; for (int i = 0; i < 3; i++) { float t = (u_time - float(i) * p_split * u_intensity) * p_speed; vec2 o = vec2(sin(t * 9.1) + sin(t * 14.3 + 1.0), cos(t * 11.7) + sin(t * 17.9)) * 0.5 * p_amount * u_intensity; vec4 k = tex((uv - 0.5) * (1.0 - 2.0 * p_amount * u_intensity) + 0.5 + o); r[i] = k[i]; al = max(al, k.a); } return vec4(r.rgb, al);`,
    [P('amount', 'Amount', 0, 0.08, 0.02, 0.001), P('speed', 'Speed', 0.2, 5, 1.5), P('split', 'Color delay', 0, 0.1, 0.035, 0.001)], { animated: true }),
  fx('body-outline', 'Cut-out outline', 'Body',
    `vec4 s = tex(uv); vec3 k = mix(vec3(1.0), clamp(abs(mod(p_hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0), p_color); float a = 0.0; vec2 r = p_width * u_res.y / 1080.0 / u_res; for (int i = 0; i < 48; i++) { float t = float(i) * 0.2618; a = max(a, tex(uv + vec2(cos(t), sin(t)) * r * (i < 24 ? 1.0 : 0.5)).a); } return s + vec4(k, 1.0) * a * (1.0 - s.a);`,
    [P('width', 'Width', 1, 40, 10, 0.5), P('hue', 'Hue', 0, 1, 0.12), P('color', 'Color strength', 0, 1, 0)], { mix: true }),
  fx('body-aura', 'Aura', 'Body',
    `vec4 s = tex(uv); vec3 k = mix(vec3(1.0), clamp(abs(mod(p_hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0), p_color); float a = 0.0, w = 0.0; float pu = 1.0 + p_pulse * 0.4 * sin(u_time * 5.0); vec2 r = p_size * pu * u_res.y / 1080.0 / u_res; for (int i = 0; i < 64; i++) { float n = float(i) + 0.5, q = sqrt(n / 64.0), t = n * 2.39996, g = 1.0 - q * 0.8; a += tex(uv + vec2(cos(t), sin(t)) * q * r).a * g; w += g; } a = clamp(a / w * 1.7, 0.0, 1.0); return s + vec4(k, 1.0) * a * (1.0 - s.a);`,
    [P('size', 'Size', 5, 160, 70, 1), P('pulse', 'Pulse', 0, 1, 0.5), P('hue', 'Hue', 0, 1, 0.55), P('color', 'Color strength', 0, 1, 0.8)], { mix: true, animated: true }),
  fx('body-shadow', 'Cast shadow', 'Body',
    `vec4 s = tex(uv); vec2 o = vec2(-p_x, p_y) * u_res.y / 1080.0 / u_res; float a = 0.0; for (int i = 0; i < 32; i++) { float n = float(i) + 0.5, t = n * 2.39996; a += tex(uv + o + vec2(cos(t), sin(t)) * sqrt(n / 32.0) * p_blur * u_res.y / 1080.0 / u_res).a; } a *= p_dark / 32.0; return s + vec4(0.0, 0.0, 0.0, a) * (1.0 - s.a);`,
    [P('x', 'Right', -150, 150, 30, 1), P('y', 'Down', -150, 150, 30, 1), P('blur', 'Blur', 0, 80, 24, 1), P('dark', 'Darkness', 0, 1, 0.65)], { mix: true }),
  fx('body-current', 'Running light', 'Body',
    `vec4 s = tex(uv); float a = 0.0; vec2 r = p_width * u_res.y / 1080.0 / u_res; for (int i = 0; i < 48; i++) { float t = float(i) * 0.2618; a = max(a, tex(uv + vec2(cos(t), sin(t)) * r * (i < 24 ? 1.0 : 0.5)).a); } float an = atan(uv.y - 0.5, uv.x - 0.5) / 6.28318; vec3 k = 0.55 + 0.45 * cos(6.28318 * (an + u_time * p_speed + vec3(0.0, 0.33, 0.67))); a *= 0.35 + 0.65 * pow(0.5 + 0.5 * cos(6.28318 * (an * 2.0 - u_time * p_speed * 2.0)), 2.0); return s + vec4(k * a, a) * (1.0 - s.a);`,
    [P('width', 'Width', 1, 40, 12, 0.5), P('speed', 'Speed', 0, 3, 0.6)], { mix: true, animated: true }),
  fx('body-echo', 'Color echoes', 'Body',
    `vec4 s = tex(uv); for (int i = 1; i <= 4; i++) { float n = float(i), a = tex(uv + vec2(cos(u_time * 1.5 + n * 0.4), sin(u_time * 1.2 + n * 0.4) * 0.5) * n * p_distance * u_res.y / 1080.0 / u_res).a * (0.9 - n * 0.17); vec3 k = 0.55 + 0.45 * cos(6.28318 * (n * 0.22 + vec3(0.0, 0.33, 0.67))); s += vec4(k * a, a) * (1.0 - s.a); } return s;`,
    [P('distance', 'Distance', 2, 80, 28, 1)], { mix: true, animated: true }),
  ...PREMIUM_EFFECTS,
  ...filterEffects,
];

const byType = new Map(EFFECTS.map((e) => [e.type, e]));
export const getEffect = (type: string) => byType.get(type);

export function createEffect(type: string, overrides: Partial<EffectInstance> = {}): EffectInstance {
  const def = byType.get(type);
  if (!def) throw new Error(`Unknown effect "${type}"`);
  return { id: newId(), type, enabled: true, intensity: 1, params: defaultParams(def), ...overrides };
}
export const defaultParams = (def: EffectDef) => Object.fromEntries(def.params.map((p) => [p.key, p.default]));
