import { color, fx, P, type EffectDef } from './define';

/** Sizes are written for a 1080-line frame; this scales them to the real one. */
const PX = `(u_res.y / 1080.0 / u_res)`;
const AR = `vec2(u_res.x / u_res.y, 1.0)`;
const HIT = `float hit = exp(-fract((u_time - p_offset) * p_bpm / 60.0) * p_decay);`;
const BEAT = [P('bpm', 'Beats per minute', 30, 240, 120, 1), P('offset', 'First beat (s)', 0, 2, 0), P('decay', 'Snap', 1, 12, 4, 0.1)];

export const PREMIUM_EFFECTS: readonly EffectDef[] = [
  color('silver-wash', 'Silver wash', 'Cinematic',
    `vec3 h = mix(2.0 * c * l, 1.0 - 2.0 * (1.0 - c) * (1.0 - l), smoothstep(0.35, 0.65, l)); c = mix(c, mix(vec3(lum(h)), h, 0.55), p_strength); c = c * 0.96 + vec3(0.0, 0.005, 0.015);`, [P('strength', 'Strength', 0, 1, 0.8)]),
  color('soft-mist', 'Soft mist', 'Cinematic',
    `vec3 a = vec3(0.0); float w = 0.0; for (int i = 0; i < 56; i++) { float n = float(i) + 0.5, q = sqrt(n / 56.0), t = n * 2.39996, g = exp(-q * q * 2.2); vec3 b = un(tex(uv + vec2(cos(t), sin(t)) * q * p_radius * ${PX})); a += b * (0.35 + smoothstep(0.4, 1.0, lum(b))) * g; w += g; }
     a /= w; c = mix(c, 1.0 - (1.0 - c) * (1.0 - min(a, 1.0) * 0.75), p_amount); c = mix(c, c * 0.93 + 0.045, p_amount);`, [P('amount', 'Amount', 0, 1, 0.65), P('radius', 'Radius', 10, 160, 80, 1)]),
  color('moonlight', 'Moonlight', 'Cinematic',
    `c = mix(vec3(l), c, 0.45) * vec3(0.42, 0.6, 1.0); c = pow(max(c, 0.0), vec3(1.0 + p_depth * 0.8)) * (1.15 - p_depth * 0.35); c += vec3(0.0, 0.012, 0.045) * (1.0 - l); c *= 1.0 - 0.5 * smoothstep(0.3, 0.85, length(uv - 0.5));`, [P('depth', 'Darkness', 0, 1, 0.5)]),
  color('wide-bars', 'Widescreen bars', 'Cinematic',
    `float bar = max(0.0, 1.0 - u_res.x / u_res.y / p_ratio) * 0.5; float e = min(uv.y, 1.0 - uv.y); c *= smoothstep(bar - 0.5 / u_res.y, bar + 0.5 / u_res.y, e); if (bar <= 0.0) c = un(s);`, [P('ratio', 'Shape (width to height)', 1.85, 3, 2.39)]),
  color('anamorphic', 'Anamorphic streaks', 'Light',
    `vec3 a = vec3(0.0); float w = 0.0; for (int i = 0; i < 64; i++) { float f = (float(i) + hash(uv * u_res)) / 32.0 - 1.0, g = exp(-abs(f) * 3.0); vec3 b = un(tex(uv + vec2(f * p_length, 0.0))); a += b * smoothstep(p_threshold, 1.0, lum(b)) * g; w += g; }
     vec3 k = a / w * mix(vec3(1.0, 0.6, 0.25), vec3(0.2, 0.5, 1.0), p_cool) * p_strength; c = 1.0 - (1.0 - c) * (1.0 - min(k, 1.0));`,
    [P('threshold', 'Threshold', 0, 0.95, 0.6), P('length', 'Length', 0.05, 0.8, 0.4), P('strength', 'Strength', 0, 6, 2.6, 0.1), P('cool', 'Warm to blue', 0, 1, 1)]),
  color('sun-rays', 'Sun rays', 'Light',
    `vec2 o = vec2(p_x, p_y), d = (o - uv) * p_length / 48.0; float j = hash(uv * u_res), w = 1.0; vec3 a = vec3(0.0); for (int i = 0; i < 48; i++) { vec3 b = un(tex(uv + d * (float(i) + j))); a += b * smoothstep(p_threshold, 1.0, lum(b)) * w; w *= 0.965; }
     float sh = 0.75 + 0.25 * noise2(vec2(atan(uv.y - o.y, uv.x - o.x) * 14.0, u_time * 0.6)); c = 1.0 - (1.0 - c) * (1.0 - min(a / 23.0 * vec3(1.0, 0.88, 0.68) * p_strength * sh, 1.0));`,
    [P('x', 'Sun X', 0, 1, 0.5), P('y', 'Sun Y', 0, 1, 0.9), P('length', 'Length', 0.1, 1, 0.8), P('threshold', 'Threshold', 0, 0.95, 0.45), P('strength', 'Strength', 0, 4, 1.8, 0.1)], true),
  fx('lens-bokeh', 'Lens bokeh', 'Blur',
    `float r = p_radius * u_intensity; vec4 a = vec4(0.0); float w = 0.0, j = hash(uv * u_res) * 0.35; for (int i = 0; i < 80; i++) { float n = float(i) + 0.5, q = sqrt(n / 80.0), t = n * 2.39996 + j, h = cos(0.523599) / cos(mod(t, 1.047198) - 0.523599); vec4 b = tex(uv + vec2(cos(t), sin(t)) * q * h * r * ${PX}); float g = 1.0 + pow(lum(b.rgb), 5.0) * p_highlights * u_intensity; a += b * g; w += g; } return a / w;`,
    [P('radius', 'Radius', 0, 60, 22, 0.5), P('highlights', 'Highlight shapes', 0, 20, 8, 0.5)]),
  fx('tilt-shift', 'Miniature focus', 'Blur',
    `float d = abs((uv.y - p_center) * cos(radians(p_angle)) + (uv.x - 0.5) * sin(radians(p_angle))), r = smoothstep(p_width, p_width + 0.35, d) * p_radius * u_intensity; vec4 a = vec4(0.0); for (int i = 0; i < 56; i++) { float n = float(i) + 0.5, t = n * 2.39996; a += tex(uv + vec2(cos(t), sin(t)) * sqrt(n / 56.0) * r * ${PX}); } a /= 56.0;
     vec3 c = un(a); return re(clamp(mix(vec3(lum(c)), c, 1.0 + 0.25 * u_intensity), 0.0, 1.0), a.a);`, [P('center', 'Focus height', 0, 1, 0.45), P('width', 'Focus size', 0, 0.4, 0.08), P('radius', 'Blur', 0, 60, 34, 0.5), P('angle', 'Angle', -90, 90, 0, 1)]),
  fx('spin-blur', 'Spin blur', 'Blur',
    `vec4 a = vec4(0.0); float j = hash(uv * u_res); for (int i = 0; i < 36; i++) a += tex(rot(uv, ((float(i) + j) / 36.0 - 0.5) * p_amount * u_intensity)); return a / 36.0;`, [P('amount', 'Amount', 0, 1.5, 0.25)]),
  fx('frosted-glass', 'Frosted glass', 'Blur',
    `vec2 g = uv * u_res / max(1.0, p_grain * u_res.y / 1080.0); vec4 a = vec4(0.0); for (int i = 0; i < 12; i++) { float n = float(i); vec2 o = vec2(noise2(g + n * 7.1), noise2(g + 31.0 + n * 3.7)) - 0.5; a += tex(uv + o * 2.0 * p_amount * u_intensity * ${PX}); } return a / 12.0;`, [P('amount', 'Amount', 0, 120, 45, 1), P('grain', 'Grain size', 1, 12, 3, 0.1)]),
  fx('ribbed-glass', 'Ribbed glass', 'Distort',
    `float t = radians(p_angle); vec2 x = vec2(cos(t), sin(t)); float f = fract(dot((uv - 0.5) * ${AR}, x) * p_ribs) - 0.5; vec4 a = vec4(0.0); for (int i = 0; i < 8; i++) a += tex(uv + x / ${AR} * (f * 1.8 + (float(i) / 7.0 - 0.5) * 0.25) * p_amount * u_intensity / p_ribs * 3.0); a /= 8.0;
     return vec4(clamp(a.rgb * (1.0 - 0.25 * u_intensity * smoothstep(0.25, 0.5, f)) + 0.1 * u_intensity * a.a * smoothstep(-0.38, -0.5, f), 0.0, a.a), a.a);`, [P('ribs', 'Ribs', 4, 60, 18, 1), P('amount', 'Bend', 0, 2, 0.9), P('angle', 'Angle', 0, 180, 0, 1)]),
  fx('heat-haze', 'Heat haze', 'Distort',
    `vec2 q = uv * ${AR} * p_scale - vec2(0.0, u_time * p_speed); vec2 o = vec2(noise2(q) + noise2(q * 2.3 + 5.0) * 0.5, noise2(q + 19.0) * 0.6) - vec2(0.75, 0.3); return tex(uv + o * p_amount * u_intensity * mix(1.0, 0.35, uv.y));`, [P('amount', 'Amount', 0, 0.08, 0.018, 0.001), P('scale', 'Scale', 2, 30, 12, 0.5), P('speed', 'Speed', 0, 8, 2.5, 0.1)], { animated: true }),
  fx('prism-echo', 'Prism echoes', 'Distort',
    `vec4 a = vec4(0.0), w = vec4(0.0); for (int i = 0; i < 18; i++) { float f = float(i) / 17.0; vec3 b = clamp(vec3(1.0 - f * 2.0, 1.0 - abs(f * 2.0 - 1.0), f * 2.0 - 1.0), 0.0, 1.0); vec4 g = vec4(b, (b.r + b.g + b.b) / 3.0); vec2 q = uv - 0.5; float d = length(q * ${AR}); a += tex(0.5 + q * (1.0 - (f - 0.5) * p_amount * u_intensity * smoothstep(0.05, 0.75, d) * 2.0)) * g; w += g; } a /= w; return vec4(a.rgb, max(a.a, max(a.r, max(a.g, a.b))));`,
    [P('amount', 'Amount', 0, 0.6, 0.2)]),
  fx('cracked-glass', 'Cracked glass', 'Distort',
    `vec2 p = uv * ${AR} * p_pieces, c0 = floor(p), id = vec2(0.0); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = c0 + vec2(x, y); float d = distance(p, g + 0.1 + 0.8 * vec2(hash(g + 11.0), hash(g + 37.0))); if (d < a) { b = a; a = d; id = g; } else b = min(b, d); }
     vec2 o = vec2(hash(id + 3.0), hash(id + 8.0)) - 0.5; vec4 s = tex(uv + o * p_amount * u_intensity); float e = exp(-(b - a) * 60.0) * 0.6 + max(o.x, 0.0) * 0.25; return vec4(min(s.rgb + e * u_intensity * s.a, vec3(s.a)), s.a);`, [P('amount', 'Offset', 0, 0.3, 0.09), P('pieces', 'Pieces', 2, 16, 5, 0.5)]),
  color('hologram', 'Hologram', 'Glitch',
    `float k = floor(u_time * 9.0), j = step(0.93, hash(vec2(floor(uv.y * 30.0), k))) * (hash(vec2(k, 5.0)) - 0.5) * 0.09; vec3 a = vec3(lum(un(tex(uv + vec2(j + 0.006, 0.0)))), lum(un(tex(uv + vec2(j, 0.0)))), lum(un(tex(uv + vec2(j - 0.006, 0.0))))); vec2 d = 2.0 / u_res; float e = abs(lum(un(tex(uv + vec2(d.x, 0.0)))) - lum(un(tex(uv - vec2(d.x, 0.0))))) + abs(lum(un(tex(uv + vec2(0.0, d.y)))) - lum(un(tex(uv - vec2(0.0, d.y)))));
     vec3 t = 0.5 + 0.5 * cos(6.28318 * (p_hue + uv.y * 0.15 + vec3(0.0, 0.33, 0.67))); c = a * (0.25 + t) + e * 1.6 * t; c *= 0.78 + 0.22 * sin(uv.y * u_res.y / max(1.0, u_res.y / 360.0) * 3.14159 - u_time * 8.0); c += t * 0.22 * smoothstep(0.08, 0.0, abs(fract(uv.y + u_time * 0.25) - 0.5)); c *= 0.93 + 0.07 * hash(vec2(k, 2.0));`, [P('hue', 'Hue', 0, 1, 0.42)], true),
  fx('block-drift', 'Block drift', 'Glitch',
    `float k = floor(u_time * p_speed), f = fract(u_time * p_speed); vec2 n = vec2(28.0, 28.0 * u_res.y / u_res.x), b = floor(uv * n), g = floor(b / 4.0); float on = step(1.0 - p_amount, hash(g + k * 3.0)); vec3 m = tex((b + 0.5) / n).rgb; vec2 v = (m.rg - m.gb + vec2(hash(g + k), hash(g + k + 6.0)) - 0.5) * 0.35 * f * on * u_intensity; return tex(mir(uv + v));`,
    [P('amount', 'Amount', 0, 1, 0.55), P('speed', 'Speed', 0.5, 8, 2, 0.1)], { animated: true }),
  color('oil-paint', 'Oil paint', 'Stylize',
    `vec2 d = p_size * ${PX}; float best = 9.0; vec3 pick = c; for (int k = 0; k < 4; k++) { vec2 q = vec2(k == 0 || k == 3 ? -1.0 : 1.0, k < 2 ? -1.0 : 1.0); vec3 m = vec3(0.0), v = vec3(0.0); for (int i = 0; i < 16; i++) { vec3 b = un(tex(uv + q * vec2(float(i % 4), float(i / 4)) * d)); m += b; v += b * b; } m /= 16.0; v = abs(v / 16.0 - m * m); float e = v.r + v.g + v.b; if (e < best) { best = e; pick = m; } }
     c = mix(vec3(lum(pick)), pick, 1.2); c += (noise2(uv * u_res / u_res.y * vec2(60.0, 220.0)) - 0.5) * 0.06;`, [P('size', 'Brush size', 0.5, 8, 4.5, 0.1)]),
  color('comic-book', 'Comic book', 'Stylize',
    `vec2 d = 1.6 * max(${PX}, 0.7 / u_res); vec3 gx = un(tex(uv + vec2(d.x, 0.0))) - un(tex(uv - vec2(d.x, 0.0))), gy = un(tex(uv + vec2(0.0, d.y))) - un(tex(uv - vec2(0.0, d.y))); float e = smoothstep(0.12, 0.4, length(vec2(length(gx), length(gy))) * p_ink); vec3 h = floor(c * 5.0 + 0.5) / 5.0; h = mix(vec3(lum(h)), h, 1.45);
     vec2 q = mat2(0.707, -0.707, 0.707, 0.707) * (uv * u_res) / (p_dots * u_res.y / 1080.0); float dt = smoothstep(0.05, -0.05, length(fract(q) - 0.5) - 0.42 * (1.0 - smoothstep(0.15, 0.65, l))); c = mix(h * 1.08, h * 0.55, dt * 0.7) * (1.0 - e);`, [P('ink', 'Ink lines', 0, 3, 1.2, 0.1), P('dots', 'Dot size', 4, 30, 10, 0.5)]),
  color('liquid-chrome', 'Liquid chrome', 'Stylize',
    `vec2 d = 5.0 * ${PX}; vec2 g = vec2(lum(un(tex(uv + vec2(d.x, 0.0)))) - lum(un(tex(uv - vec2(d.x, 0.0)))), lum(un(tex(uv + vec2(0.0, d.y)))) - lum(un(tex(uv - vec2(0.0, d.y))))); float v = l * p_bands + g.x * 1.5 + g.y + u_time * p_speed; float m = 0.5 + 0.5 * sin(v * 6.28318), n = 0.5 + 0.5 * sin(v * 12.566 + 1.0);
     c = mix(vec3(0.05, 0.06, 0.09), vec3(0.93, 0.95, 1.0), smoothstep(0.15, 0.85, m)); c = mix(c, vec3(0.45, 0.52, 0.66), n * 0.35); c = c * (0.55 + 0.6 * l) + pow(m, 12.0) * 0.3;`, [P('bands', 'Reflections', 0.5, 5, 1.6, 0.1), P('speed', 'Speed', 0, 2, 0.2)], true),
  color('foil', 'Holographic foil', 'Stylize',
    `float n = fbm(uv * ${AR} * 3.0 + u_time * 0.15 * p_speed), v = (uv.x + uv.y) * 1.3 + n * 1.4 + l * 0.8 + u_time * 0.12 * p_speed; vec3 r = 0.55 + 0.3 * cos(6.28318 * (v + vec3(0.0, 0.33, 0.67))); float sp = pow(hash(floor(uv * u_res / max(1.5, u_res.y / 540.0))), 40.0) * (0.5 + 0.5 * sin(u_time * 5.0 + n * 40.0)); vec3 o = mix(2.0 * c * r, 1.0 - 2.0 * (1.0 - c) * (1.0 - r), smoothstep(0.3, 0.7, l)); c = mix(c, o, p_amount) + sp * 0.8 * p_amount;`,
    [P('amount', 'Amount', 0, 1, 0.6), P('speed', 'Speed', 0, 4, 1)], true),
  color('drifting-fog', 'Drifting fog', 'Overlay',
    `vec2 q = uv * ${AR} * 1.8; float t = u_time * p_speed * 0.15, n = fbm(q + vec2(t, 0.0) + 1.5 * fbm(q * 1.3 - vec2(t * 0.6, t * 0.2))); float f = smoothstep(0.25, 0.8, n) * mix(1.0, 0.45, smoothstep(0.0, 0.9, uv.y)) * p_density; c = mix(c, vec3(0.8, 0.83, 0.88), clamp(f, 0.0, 0.95));`, [P('density', 'Density', 0, 1.2, 0.75), P('speed', 'Speed', 0, 5, 1)], true),
  color('rising-embers', 'Rising embers', 'Overlay',
    `for (int i = 0; i < 4; i++) { float n = float(i), z = 5.0 + n * 3.5; vec2 q = uv * ${AR} * z; q.y -= u_time * (0.9 + n * 0.35) * p_speed; q.x += sin(q.y * 1.1 + u_time * 0.7 + n * 2.0) * 0.45; vec2 g = floor(q); float h = hash(g + n * 13.0); if (h < p_density) { vec2 o = vec2(hash(g + 2.3), hash(g + 6.1)) * 0.6 + 0.2; float d = length(fract(q) - o), tw = 0.55 + 0.45 * sin(u_time * 7.0 + h * 90.0); c += (vec3(1.0, 0.8, 0.45) * smoothstep(0.05, 0.01, d) + vec3(1.0, 0.32, 0.05) * exp(-d * 16.0) * smoothstep(0.35, 0.15, d) * 0.8) * tw * (1.1 - n * 0.18); } }
     c += vec3(0.22, 0.07, 0.0) * (1.0 - smoothstep(0.0, 0.6, uv.y)) * p_density;`, [P('density', 'Density', 0, 1, 0.45), P('speed', 'Speed', 0, 4, 1)], true),
  color('dust-motes', 'Floating dust', 'Overlay',
    `for (int i = 0; i < 4; i++) { float n = float(i), z = 3.5 + n * 3.0; vec2 q = uv * ${AR} * z + vec2(sin(u_time * 0.25 + n) * 0.6 + u_time * 0.08, cos(u_time * 0.2 + n * 2.0) * 0.5) * p_speed; vec2 g = floor(q); float h = hash(g + n * 23.0); if (h < p_density) { vec2 o = vec2(hash(g + 4.4), hash(g + 9.2)) * 0.6 + 0.2; float r = 0.025 + 0.09 * hash(g + 1.7) * (1.0 - n * 0.2); c += vec3(1.0, 0.93, 0.8) * smoothstep(r, r * 0.35, length(fract(q) - o)) * (0.18 + 0.3 * (0.5 + 0.5 * sin(u_time * 1.3 + h * 60.0))); } }`,
    [P('density', 'Density', 0, 1, 0.55), P('speed', 'Speed', 0, 4, 1)], true),
  color('water-light', 'Water light', 'Overlay',
    `vec2 q = uv * ${AR} * p_scale; float t = u_time * p_speed; q += vec2(noise2(q * 0.7 + t * 0.3), noise2(q * 0.7 - t * 0.25 + 8.0)) * 1.4; float a = 1.0 - abs(noise2(q + t * 0.35) * 2.0 - 1.0), b = 1.0 - abs(noise2(q * 1.35 - t * 0.4 + 5.0) * 2.0 - 1.0); float k = pow(a, 7.0) + pow(b, 7.0) * 0.8 + pow(a * b, 3.0); c = c * vec3(0.8, 0.96, 1.04) + vec3(0.55, 0.92, 1.0) * k * p_strength * (0.25 + 0.6 * l);`,
    [P('strength', 'Strength', 0, 2, 0.4), P('scale', 'Scale', 1, 14, 5, 0.1), P('speed', 'Speed', 0, 4, 1)], true),
  fx('handheld', 'Handheld camera', 'Motion',
    `float t = u_time * p_speed; vec2 n = vec2(noise2(vec2(t, 3.0)) + noise2(vec2(t * 2.7, 9.0)) * 0.35, noise2(vec2(t * 0.9, 17.0)) + noise2(vec2(t * 2.3, 29.0)) * 0.35) - 0.675; float r = (noise2(vec2(t * 0.7, 41.0)) - 0.5) * p_amount * 0.9 * u_intensity; vec2 w = rot(uv, r); return tex((w - 0.5) * (1.0 - 2.6 * p_amount * u_intensity) + 0.5 + n * p_amount * 1.4 * u_intensity);`,
    [P('amount', 'Amount', 0, 0.1, 0.03, 0.001), P('speed', 'Speed', 0.2, 5, 1.2)], { animated: true }),
  fx('breathing-zoom', 'Breathing zoom', 'Motion', `float k = 0.5 - 0.5 * cos(u_time * p_speed * 6.28318); return tex((uv - 0.5) * (1.0 - p_amount * u_intensity * (0.1 + 0.9 * k)) + 0.5);`, [P('amount', 'Amount', 0, 0.5, 0.12), P('speed', 'Breaths per second', 0.05, 2, 0.25)], { animated: true }),
  fx('beat-lens', 'Beat lens punch', 'Beat',
    `${HIT} vec2 q = uv - 0.5; float d = dot(q * ${AR}, q * ${AR}), h = hit * p_amount * u_intensity; vec4 a = vec4(0.0), w = vec4(0.0); for (int i = 0; i < 15; i++) { float f = float(i) / 14.0; vec3 b = clamp(vec3(1.0 - f * 2.0, 1.0 - abs(f * 2.0 - 1.0), f * 2.0 - 1.0), 0.0, 1.0); vec4 g = vec4(b, (b.r + b.g + b.b) / 3.0); a += tex(mir(0.5 + q * (1.0 - h * (0.5 - d * (0.6 + f * 0.8))))) * g; w += g; } a /= w; return vec4(a.rgb, max(a.a, max(a.r, max(a.g, a.b))));`,
    [P('amount', 'Amount', 0, 1, 0.5), ...BEAT], { animated: true }),
];
