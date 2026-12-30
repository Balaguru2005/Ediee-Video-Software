export interface ParamDef { key: string; label: string; min: number; max: number; step: number; default: number }
export type EffectCategory = 'Cinematic' | 'Vintage' | 'Color' | 'Blur' | 'Light' | 'Glitch' | 'Detail' | 'Stylize' | 'Distort' | 'Motion' | 'Overlay' | 'Beat' | 'Key' | 'Body' | 'Filter';
export interface EffectDef {
  type: string;
  name: string;
  category: EffectCategory;
  params: ParamDef[];
  /**
   * GLSL body of `vec4 effect(vec2 uv)`. Input and output are premultiplied.
   * Available: tex(uv), u_res, u_time, u_seed, u_intensity, u_pass, u_velocity, p_<param>,
   * and helpers lum(), hash(), noise2(), fbm(), rot(), mir() (mirrors past the edge),
   * un() (unpremultiply), re() (premultiply).
   */
  glsl: string;
  /** Host blends original and result by intensity. Otherwise the shader uses u_intensity itself. */
  mix: boolean;
  passes?: number;
  /** Output changes over time even on a still image. */
  animated?: boolean;
}

export const P = (key: string, label: string, min: number, max: number, def: number, step = 0.01): ParamDef => ({ key, label, min, max, step, default: def });
export const color = (type: string, name: string, category: EffectCategory, body: string, params: ParamDef[] = [], animated = false): EffectDef => ({
  type, name, category, params, mix: true, animated,
  glsl: `vec4 s = tex(uv); vec3 c = un(s); float l = lum(c); ${body} return re(clamp(c, 0.0, 1.0), s.a);`,
});
export const fx = (type: string, name: string, category: EffectCategory, glsl: string, params: ParamDef[] = [], extra: Partial<EffectDef> = {}): EffectDef =>
  ({ type, name, category, params, glsl, mix: false, ...extra });
