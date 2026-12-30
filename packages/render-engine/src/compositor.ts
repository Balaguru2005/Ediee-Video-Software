import type { Clip, EffectInstance, Transition } from '@ove/shared-types';
import { getEffect, type EffectDef, type Lut3D } from '@ove/effects-engine';
import { directionVector, getTransition, type TransitionDef } from '@ove/transition-engine';
import type { LayerNode } from './frame-graph';

const VERT = `#version 300 es
in vec2 a; out vec2 v; void main() { v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;
const COMMON = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 v; out vec4 o; uniform vec2 u_res;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 un(vec4 c) { return c.a > 0.0 ? c.rgb / c.a : vec3(0.0); }
vec4 re(vec3 c, float a) { return vec4(c * a, a); }
vec2 rot(vec2 uv, float r) { vec2 k = vec2(u_res.x / u_res.y, 1.0); vec2 p = (uv - 0.5) * k; float c = cos(r), s = sin(r); return mat2(c, -s, s, c) * p / k + 0.5; }
vec2 mir(vec2 p) { return 1.0 - abs(mod(p, 2.0) - 1.0); }
float noise2(vec2 p) { vec2 g = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(g), hash(g + vec2(1.0, 0.0)), f.x), mix(hash(g + vec2(0.0, 1.0)), hash(g + 1.0), f.x), f.y); }
float fbm(vec2 p) { float n = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { n += w * noise2(p); p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.03 + 17.0; w *= 0.5; } return n / 0.9375; }
`;
/** Maps each output pixel back into the clip: transform, crop, key, matte and mask in one pass. */
const PLACE = `${COMMON}
uniform sampler2D u_src, u_matte; uniform vec2 u_pos, u_size, u_flip; uniform float u_rot, u_hasMatte;
uniform vec4 u_crop; uniform vec3 u_stab;
uniform vec4 u_key, u_keyColor; uniform vec3 u_keyEdge; uniform int u_mask; uniform vec4 u_maskRect; uniform vec3 u_maskOpt;
vec2 cc(vec3 c) { return vec2(dot(c, vec3(-0.1146, -0.3854, 0.5)), dot(c, vec3(0.5, -0.4542, -0.0458))); }
float keyAt(vec2 uv) { return smoothstep(u_key.y * 0.5, u_key.y * 0.5 + u_key.z * 0.5 + 0.001, distance(cc(un(texture(u_src, uv))), cc(u_keyColor.rgb))); }
void main() {
  vec2 p = vec2(v.x - 0.5, 0.5 - v.y) * u_res - u_pos;
  float c = cos(u_rot), s = sin(u_rot); p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  vec2 q = p / u_size + 0.5;
  vec2 d = (0.5 - abs(q - 0.5)) * u_size + 0.5;
  float edge = clamp(d.x, 0.0, 1.0) * clamp(d.y, 0.0, 1.0);
  if (edge <= 0.0) { o = vec4(0.0); return; }
  vec2 m = q;
  q = mix(q, 1.0 - q, u_flip);
  vec2 uv = u_crop.xy + q * (1.0 - u_crop.xy - u_crop.zw);
  uv = (uv - 0.5) / u_stab.z + 0.5 + u_stab.xy;
  uv = clamp(uv, vec2(0.0), vec2(1.0));
  vec4 t = texture(u_src, uv);
  if (u_key.x > 0.5) {
    vec3 rgb = un(t); float dist = distance(cc(rgb), cc(u_keyColor.rgb));
    float a = keyAt(uv);
    if (u_keyEdge.x > 0.0) { vec2 z = vec2(textureSize(u_src, 0)); vec2 e = u_keyEdge.x * 10.0 * (z.y / 1080.0) / z; for (int i = 0; i < 16; i++) { float t = float(i) * 0.785398; a = min(a, keyAt(clamp(uv + vec2(cos(t), sin(t)) * e * (i < 8 ? 1.0 : 0.5), 0.0, 1.0))); } }
    a = clamp((a - u_keyEdge.y) / max(u_keyEdge.z - u_keyEdge.y, 0.01), 0.0, 1.0);
    float sp = (1.0 - smoothstep(u_key.y * 0.5, u_key.y * 0.5 + 0.35, dist)) * u_key.w;
    rgb = mix(rgb, vec3(lum(rgb)), sp); t = re(rgb, t.a * a);
  }
  if (u_hasMatte > 0.5) t *= smoothstep(0.1, 0.9, texture(u_matte, uv).r);
  if (u_mask > 0) {
    float r = u_maskOpt.x, f = max(u_maskOpt.y, 0.002); vec2 k = vec2(u_size.x / u_size.y, 1.0);
    vec2 w = (m - u_maskRect.xy) * k; float cr = cos(r), sr = sin(r); w = vec2(cr * w.x + sr * w.y, -sr * w.x + cr * w.y);
    vec2 h = max(u_maskRect.zw * k * 0.5, vec2(1e-4)); float a;
    if (u_mask == 1) { vec2 e = abs(w) - h; a = 1.0 - smoothstep(-f, f, length(max(e, 0.0)) + min(max(e.x, e.y), 0.0)); }
    else if (u_mask == 2) a = 1.0 - smoothstep(-f, f, (length(w / h) - 1.0) * min(h.x, h.y));
    else a = 1.0 - smoothstep(-f, f, w.y);
    t *= mix(a, 1.0 - a, u_maskOpt.z);
  }
  o = t * edge;
}`;
const BLEND = `${COMMON}
uniform sampler2D u_back, u_layer; uniform float u_opacity; uniform int u_mode;
void main() {
  vec4 b = texture(u_back, v), l = texture(u_layer, v) * u_opacity; vec3 cb = un(b), cl = un(l), r = cl;
  if (u_mode == 1) r = cb * cl; else if (u_mode == 2) r = cb + cl - cb * cl; else if (u_mode == 3) r = min(cb + cl, 1.0);
  else if (u_mode == 4) r = mix(2.0 * cb * cl, 1.0 - 2.0 * (1.0 - cb) * (1.0 - cl), step(0.5, cb));
  o = vec4(l.rgb * (1.0 - b.a) + r * l.a * b.a + b.rgb * (1.0 - l.a), l.a + b.a * (1.0 - l.a));
}`;
const COPY = `${COMMON} uniform sampler2D u_tex; void main() { o = texture(u_tex, v); }`;

const effectShader = (d: EffectDef) => `${COMMON}
uniform sampler2D u_tex, u_orig; uniform sampler3D u_lut; uniform float u_time, u_seed, u_intensity, u_lutSize; uniform vec2 u_velocity; uniform int u_pass;
${d.params.map((p) => `uniform float p_${p.key};`).join('\n')}
vec4 tex(vec2 uv) { return texture(u_tex, uv); }
vec4 effect(vec2 uv) { ${d.glsl} }
void main() { ${d.mix ? 'o = mix(texture(u_orig, v), effect(v), u_intensity);' : 'o = effect(v);'} }`;
const transitionShader = (d: TransitionDef) => `${COMMON}
uniform sampler2D u_from, u_to, u_maskTex; uniform float u_t, u_amount; uniform vec2 u_dir;
vec4 inside(sampler2D s, vec2 uv) { vec2 k = step(vec2(0.0), uv) * step(uv, vec2(1.0)); return texture(s, uv) * k.x * k.y; }
vec4 from(vec2 uv) { return inside(u_from, uv); } vec4 to(vec2 uv) { return inside(u_to, uv); }
vec4 fromM(vec2 uv) { return texture(u_from, mir(uv)); } vec4 toM(vec2 uv) { return texture(u_to, mir(uv)); }
float snap(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - 4.0 * (1.0 - t) * (1.0 - t) * (1.0 - t); }
float hump(float t) { return sin(3.14159265 * clamp(t, 0.0, 1.0)); }
vec4 lit(vec4 c, vec3 l) { l = clamp(l, 0.0, 1.0); float a = max(c.a, lum(l)); return vec4(min(1.0 - (1.0 - c.rgb) * (1.0 - l), vec3(a)), a); }
float panel(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/** Looks at a canvas-sized plane, \`off\` in front of a pivot at depth z, turned by \`a\` along the motion axis. Gives its uv and coverage. */
vec3 card(vec2 uv, float a, float z, float off) {
  vec2 k = vec2(u_res.x / u_res.y, 1.0), ax = abs(u_dir), p = (uv - 0.5) * k; float D = 1.9, c = cos(a), s = sin(a), x = dot(p, ax), y = dot(p, ax.yx);
  vec2 d = vec2(c * x + s * D, c * D - s * x); if (d.y < 0.001) return vec3(0.0);
  float m = (c * (D + z) - off) / d.y; if (m <= 0.0) return vec3(0.0);
  vec2 q = ax * (d.x * m - s * (D + z)) + ax.yx * (y * m), e = (k * 0.5 - abs(q)) * u_res.y / m + 1.0;
  return vec3(q / k + 0.5, clamp(e.x, 0.0, 1.0) * clamp(e.y, 0.0, 1.0));
}
float maskAt(vec2 uv) { return lum(texture(u_maskTex, vec2(uv.x, 1.0 - uv.y)).rgb); }
vec4 trans(vec2 uv, float t) { ${d.glsl} }
void main() { o = trans(v, u_t); }`;

interface Program { p: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> }
interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer }
export type Source = TexImageSource;
type Uniform = number | number[] | { i: number };

export class Compositor {
  readonly gl: WebGL2RenderingContext;
  private programs = new Map<string, Program>();
  private pool: Target[] = [];
  private luts = new Map<string, { tex: WebGLTexture; size: number }>();
  private emptyLut: WebGLTexture;
  private srcTex: WebGLTexture;
  private matteTex: WebGLTexture;
  private maskTex: WebGLTexture;
  private vao: WebGLVertexArrayObject;
  width = 0;
  height = 0;

  constructor(readonly canvas: OffscreenCanvas | HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: true }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('This device does not support WebGL 2, which the editor needs to draw video.');
    this.gl = gl;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    [this.srcTex, this.matteTex, this.maskTex] = [this.texture(), this.texture(), this.texture()];
    this.emptyLut = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, this.emptyLut);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  private texture() {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  resize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    this.canvas.width = this.width = w;
    this.canvas.height = this.height = h;
    for (const t of this.pool) { this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fbo); }
    this.pool = [];
  }

  private acquire(): Target {
    const spare = this.pool.pop();
    if (spare) return spare;
    const gl = this.gl, tex = this.texture(), fbo = gl.createFramebuffer()!;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.width, this.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo };
  }
  release(t: Target) { this.pool.push(t); }

  private program(key: string, frag: () => string): Program {
    let pr = this.programs.get(key);
    if (pr) return pr;
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag()]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader "${key}" failed: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader "${key}" failed to link: ${gl.getProgramInfoLog(p)}`);
    pr = { p, loc: new Map() };
    this.programs.set(key, pr);
    return pr;
  }

  private draw(pr: Program, target: Target | null, textures: Record<string, WebGLTexture>, uniforms: Record<string, Uniform>, lut?: WebGLTexture) {
    const gl = this.gl;
    gl.useProgram(pr.p);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null);
    gl.viewport(0, 0, this.width, this.height);
    const loc = (n: string) => {
      if (!pr.loc.has(n)) pr.loc.set(n, gl.getUniformLocation(pr.p, n));
      return pr.loc.get(n)!;
    };
    let unit = 0;
    for (const [n, t] of Object.entries(textures)) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(loc(n), unit++);
    }
    if (lut) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_3D, lut);
      gl.uniform1i(loc('u_lut'), unit);
    }
    gl.uniform2f(loc('u_res'), this.width, this.height);
    for (const [n, val] of Object.entries(uniforms)) {
      const l = loc(n);
      if (typeof val === 'number') gl.uniform1f(l, val);
      else if (!Array.isArray(val)) gl.uniform1i(l, val.i);
      else if (val.length === 2) gl.uniform2fv(l, val);
      else if (val.length === 3) gl.uniform3fv(l, val);
      else gl.uniform4fv(l, val);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private upload(tex: WebGLTexture, src: Source, mipmap: boolean) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !(typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mipmap) gl.generateMipmap(gl.TEXTURE_2D);
  }

  setLut(id: string, lut: Lut3D) {
    const gl = this.gl;
    if (this.luts.has(id)) return;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, tex);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]] as const)
      gl.texParameteri(gl.TEXTURE_3D, k, val);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB16F, lut.size, lut.size, lut.size, 0, gl.RGB, gl.FLOAT, lut.data);
    this.luts.set(id, { tex, size: lut.size });
  }
  hasLut = (id: string) => this.luts.has(id);

  clear(t: Target, rgba: [number, number, number, number]) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.clearColor(...rgba);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  begin(background: string): Target {
    const t = this.acquire();
    const n = parseInt(background.slice(1), 16);
    this.clear(t, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]);
    return t;
  }
  blank(): Target { const t = this.acquire(); this.clear(t, [0, 0, 0, 0]); return t; }

  /** Draws a source with its transform, key, matte, mask and effects into a new full-canvas layer. */
  layer(n: LayerNode, src: Source, srcWidth: number, matte: Source | null, projectWidth: number, time: number): Target {
    const k = this.width / projectWidth, c: Clip = n.clip, t = c.transform, m = c.mask, target = this.acquire();
    this.upload(this.srcTex, src, srcWidth * (1 - t.crop.left - t.crop.right) > n.width * k * 2);
    if (matte) this.upload(this.matteTex, matte, false);
    const key = parseInt(c.chroma.color.slice(1), 16);
    this.draw(this.program('place', () => PLACE), target, { u_src: this.srcTex, u_matte: this.matteTex }, {
      u_pos: [n.x * k, n.y * k], u_size: [Math.max(0.01, n.width * k), Math.max(0.01, n.height * k)], u_rot: (n.rotation * Math.PI) / 180,
      u_flip: [t.flipH ? 1 : 0, t.flipV ? 1 : 0], u_crop: [t.crop.left, t.crop.top, t.crop.right, t.crop.bottom], u_hasMatte: matte ? 1 : 0,
      u_stab: n.stabilize ? [n.stabilize.dx, n.stabilize.dy, n.stabilize.zoom] : [0, 0, 1],
      u_key: [c.chroma.enabled ? 1 : 0, c.chroma.similarity, c.chroma.smoothness, c.chroma.spill],
      u_keyEdge: [c.chroma.shrink, c.chroma.clipLow, c.chroma.clipHigh],
      u_keyColor: [(key >> 16) / 255, ((key >> 8) & 255) / 255, (key & 255) / 255, 1],
      u_mask: { i: ['none', 'rectangle', 'ellipse', 'linear'].indexOf(m.shape) }, u_maskRect: [m.x, m.y, m.width, m.height],
      u_maskOpt: [(m.rotation * Math.PI) / 180, m.feather, m.invert ? 1 : 0],
    });
    return this.effects(target, c.effects, time, n.velocity);
  }

  /** Runs effects over everything drawn so far. */
  adjust(acc: Target, list: readonly EffectInstance[], time: number, opacity: number): Target {
    const copy = this.acquire();
    this.draw(this.program('copy', () => COPY), copy, { u_tex: acc.tex }, {});
    return this.blend(acc, this.effects(copy, list, time, [0, 0]), opacity, 'normal');
  }

  private effects(input: Target, list: readonly EffectInstance[], time: number, velocity: [number, number]): Target {
    let cur = input;
    for (const e of list) {
      const def = getEffect(e.type);
      if (!def || !e.enabled || e.intensity <= 0) continue;
      const lut = e.lutMediaId ? this.luts.get(e.lutMediaId) : undefined;
      if (e.type === 'lut' && !lut) continue;
      const orig = cur;
      for (let pass = 0; pass < (def.passes ?? 1); pass++) {
        const out = this.acquire();
        this.draw(this.program(`fx:${e.type}`, () => effectShader(def)), out, { u_tex: cur.tex, u_orig: orig.tex }, {
          u_time: time, u_seed: (time * 60) % 97, u_intensity: e.intensity, u_velocity: velocity, u_pass: { i: pass }, u_lutSize: lut?.size ?? 0,
          ...Object.fromEntries(def.params.map((p) => [`p_${p.key}`, e.params[p.key] ?? p.default])),
        }, lut?.tex ?? this.emptyLut);
        if (cur !== orig) this.release(cur);
        cur = out;
      }
      if (cur !== orig) this.release(orig);
    }
    return cur;
  }

  transition(from: Target, to: Target, tr: Transition, progress: number, mask: Source | null): Target {
    const def = getTransition(tr.type === 'luma-mask' && !mask ? 'dissolve' : tr.type) ?? getTransition('dissolve')!;
    if (mask) this.upload(this.maskTex, mask, false);
    const out = this.acquire();
    this.draw(this.program(`tr:${def.type}`, () => transitionShader(def)), out, { u_from: from.tex, u_to: to.tex, u_maskTex: this.maskTex },
      { u_t: progress, u_amount: tr.intensity, u_dir: directionVector(tr.direction) });
    this.release(from);
    this.release(to);
    return out;
  }

  blend(back: Target, layer: Target, opacity: number, mode: Clip['transform']['blend']): Target {
    const out = this.acquire();
    this.draw(this.program('blend', () => BLEND), out, { u_back: back.tex, u_layer: layer.tex }, { u_opacity: opacity, u_mode: { i: ['normal', 'multiply', 'screen', 'add', 'overlay'].indexOf(mode) } });
    this.release(back);
    this.release(layer);
    return out;
  }

  present(t: Target) {
    this.draw(this.program('copy', () => COPY), null, { u_tex: t.tex }, {});
    this.release(t);
  }

  /** Compiles every built-in shader; used by tests and to warm up. */
  compile(effects: readonly EffectDef[], transitions: readonly TransitionDef[]) {
    for (const d of effects) this.program(`fx:${d.type}`, () => effectShader(d));
    for (const d of transitions) this.program(`tr:${d.type}`, () => transitionShader(d));
  }

  /** Top-down RGBA pixels of the presented frame. */
  readPixels(): Uint8Array {
    const gl = this.gl, row = this.width * 4, up = new Uint8Array(row * this.height), out = new Uint8Array(up.length);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, this.width, this.height, gl.RGBA, gl.UNSIGNED_BYTE, up);
    for (let y = 0; y < this.height; y++) out.set(up.subarray(y * row, (y + 1) * row), (this.height - 1 - y) * row);
    return out;
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
