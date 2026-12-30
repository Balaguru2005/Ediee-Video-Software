import type { EffectDef } from './define';

type RGB = readonly [number, number, number];
/** One-tap color looks, described as numbers so the shader and the panel's swatch share one definition. */
export interface Grade { contrast: number; saturation: number; gamma: number; fade: number; shadows: RGB; highlights: RGB }
export interface FilterDef { type: string; name: string; group: string; grade: Grade }

const N: RGB = [0, 0, 0];
const F = (group: string, id: string, name: string, contrast: number, saturation: number, gamma: number, fade: number, shadows: RGB = N, highlights: RGB = N): FilterDef =>
  ({ type: `filter-${id}`, name, group, grade: { contrast, saturation, gamma, fade, shadows, highlights } });

export const FILTERS: readonly FilterDef[] = [
  F('Everyday', 'fresh', 'Fresh', 1.06, 1.15, 0.9, 0, [0, 0.01, 0.02], [0, 0.02, 0.01]),
  F('Everyday', 'crisp', 'Crisp', 1.2, 1.08, 0.97, 0),
  F('Everyday', 'soft-day', 'Soft day', 0.88, 0.95, 0.88, 0.03, N, [0.03, 0.02, 0]),
  F('Everyday', 'vivid', 'Vivid', 1.12, 1.45, 1, 0),
  F('Portrait', 'peach', 'Peach', 0.96, 1.02, 0.88, 0.02, [0.04, 0.01, 0.02], [0.05, 0.02, 0]),
  F('Portrait', 'porcelain', 'Porcelain', 0.92, 0.82, 0.82, 0.02, [0.01, 0.01, 0.03], [0.02, 0.02, 0.03]),
  F('Portrait', 'rosewater', 'Rosewater', 0.95, 0.98, 0.92, 0.04, [0.06, 0, 0.04], [0.04, 0, 0.02]),
  F('Portrait', 'honey', 'Honey', 1.02, 1.1, 0.94, 0.01, [0.05, 0.02, -0.02], [0.06, 0.03, -0.05]),
  F('Landscape', 'evergreen', 'Evergreen', 1.1, 1.1, 1, 0, [-0.03, 0.04, 0], [0, 0.03, -0.02]),
  F('Landscape', 'lagoon', 'Lagoon', 1.08, 1.2, 0.96, 0, [-0.04, 0.03, 0.07], [-0.02, 0.03, 0.03]),
  F('Landscape', 'desert', 'Desert', 1.1, 1.05, 0.98, 0.02, [0.06, 0.01, -0.03], [0.08, 0.03, -0.07]),
  F('Landscape', 'alpine', 'Alpine', 1.15, 0.85, 0.94, 0, [-0.02, 0.01, 0.06], [0, 0.02, 0.05]),
  F('Film', 'matinee', 'Matinee', 1.12, 0.9, 1.04, 0.05, [-0.03, 0.03, 0.05], [0.07, 0.03, -0.03]),
  F('Film', 'faded-print', 'Faded print', 0.85, 0.75, 0.95, 0.12, [0.03, 0.02, 0.05], [0.04, 0.02, -0.03]),
  F('Film', 'silver-screen', 'Silver screen', 1.3, 0.35, 1.05, 0, [0, 0.01, 0.02]),
  F('Film', 'thriller', 'Thriller', 1.25, 0.65, 1.12, 0, [-0.03, 0.03, 0.02], [0, 0.03, -0.03]),
  F('Mood', 'midnight', 'Midnight', 1.1, 0.7, 1.35, 0, [-0.02, 0.01, 0.1], [-0.05, 0, 0.08]),
  F('Mood', 'dusk', 'Dusk', 1.05, 1.05, 1.1, 0.03, [0.05, -0.01, 0.1], [0.1, 0.01, -0.02]),
  F('Mood', 'neon-alley', 'Neon alley', 1.2, 1.35, 1.1, 0, [0.06, -0.03, 0.12], [-0.03, 0.05, 0.06]),
  F('Mood', 'overcast', 'Overcast', 0.92, 0.55, 1.02, 0.05, [0, 0.01, 0.04], [-0.01, 0, 0.02]),
  F('Mono', 'charcoal', 'Charcoal', 1.4, 0, 1.1, 0),
  F('Mono', 'pearl', 'Pearl', 0.9, 0, 0.85, 0.04),
  F('Mono', 'coffee', 'Coffee', 1.05, 0, 1, 0.03, [0.06, 0.02, -0.03], [0.05, 0.01, -0.08]),
  F('Mono', 'blueprint', 'Blueprint', 1.1, 0, 1, 0.03, [-0.02, 0.03, 0.15], [-0.08, 0, 0.05]),
  F('Everyday', 'sunlit', 'Sunlit', 1.02, 1.12, 0.86, 0.01, [0.03, 0.01, 0], [0.05, 0.035, -0.03]),
  F('Everyday', 'cotton', 'Cotton', 0.9, 0.85, 0.85, 0.05, [0.02, 0.015, 0.01], [0.02, 0.01, 0]),
  F('Food', 'fresh-market', 'Fresh market', 1.1, 1.3, 0.92, 0, [0, 0.01, -0.01], [0.03, 0.02, -0.02]),
  F('Food', 'warm-plate', 'Warm plate', 1.08, 1.22, 0.93, 0, [0.04, 0.01, -0.02], [0.05, 0.02, -0.04]),
  F('Landscape', 'maple', 'Maple', 1.08, 1.15, 1, 0.01, [0.05, -0.01, -0.02], [0.08, 0.01, -0.06]),
  F('Landscape', 'glacier', 'Glacier', 1.05, 0.72, 0.88, 0.02, [-0.01, 0.02, 0.07], [0.01, 0.03, 0.06]),
  F('Landscape', 'palm-beach', 'Palm beach', 1.1, 1.35, 0.92, 0, [-0.02, 0.03, 0.04], [0.04, 0.02, -0.01]),
  F('Film', 'drained-silver', 'Drained silver', 1.35, 0.5, 1, 0, [0, 0, 0.01], [0.02, 0.02, 0]),
  F('Film', 'rainy-road', 'Rainy road', 0.98, 0.6, 1.1, 0.06, [-0.02, 0.02, 0.05], [-0.02, 0.01, 0.02]),
  F('Film', 'seventies-roll', 'Seventies roll', 0.95, 0.95, 0.95, 0.07, [0.06, 0.02, -0.01], [0.06, 0.03, -0.08]),
  F('Film', 'slide-film', 'Slide film', 1.22, 1.25, 1.06, 0, [0.01, 0, 0.03], [0.03, 0.01, -0.02]),
  F('Mood', 'pastel-wave', 'Pastel wave', 0.9, 1.2, 0.95, 0.06, [0.1, 0, 0.14], [0, 0.03, 0.05]),
  F('Mood', 'haunted', 'Haunted', 1.2, 0.45, 1.25, 0, [-0.02, 0.03, 0.01], [-0.03, 0.03, -0.03]),
  F('Mood', 'mint-air', 'Mint air', 0.92, 0.85, 0.9, 0.05, [0, 0.04, 0.03], [-0.02, 0.04, 0.02]),
  F('Mood', 'reactor', 'Reactor', 1.2, 0.8, 1.08, 0, [-0.04, 0.05, 0.05], [0, 0.05, -0.02]),
  F('Mono', 'ink', 'Ink', 1.75, 0, 1.15, 0),
  F('Everyday', 'clear-sky', 'Clear sky', 1.08, 1.18, 0.92, 0, [-0.02, 0.01, 0.05], [0, 0.01, 0.02]),
  F('Everyday', 'oak', 'Oak', 1.02, 0.88, 0.98, 0.03, [0.05, 0.02, -0.02], [0.03, 0.01, -0.04]),
  F('Portrait', 'studio-skin', 'Studio skin', 1.05, 0.95, 0.9, 0, [0.01, 0, 0.01], [0.03, 0.01, 0]),
  F('Portrait', 'candlelight', 'Candlelight', 1.08, 1.05, 1.05, 0.01, [0.06, 0.02, -0.03], [0.1, 0.04, -0.08]),
  F('Film', 'after-midnight', 'After midnight', 1.18, 0.75, 1.2, 0.02, [0.01, 0, 0.07], [0.05, 0.02, -0.02]),
  F('Film', 'pocket-camera', 'Pocket camera', 1.18, 1.1, 0.86, 0.03, [0, 0.02, 0.05], [0.04, 0.04, 0.02]),
  F('Film', 'sci-lab', 'Sci lab', 1.15, 0.6, 0.98, 0, [-0.03, 0.03, 0.07], [-0.03, 0.03, 0.05]),
  F('Mood', 'arcade', 'Arcade', 1.25, 1.5, 1.05, 0.02, [0.1, -0.04, 0.12], [0.02, 0.02, 0.08]),
  F('Mood', 'cotton-candy', 'Cotton candy', 0.88, 1.05, 0.88, 0.05, [0.07, 0, 0.08], [0.05, -0.01, 0.05]),
  F('Mood', 'amber-glass', 'Amber glass', 1.1, 0.9, 1.02, 0.02, [0.08, 0.03, -0.04], [0.1, 0.04, -0.12]),
];

const f = (n: number) => n.toFixed(4), v = (c: RGB) => `vec3(${c.map(f).join(', ')})`;
export const filterEffects: readonly EffectDef[] = FILTERS.map(({ type, name, grade: g }) => ({
  type, name, category: 'Filter', params: [], mix: true,
  glsl: `vec4 s = tex(uv); vec3 c = pow(max(un(s), 0.0), vec3(${f(g.gamma)})); c = clamp((c - 0.5) * ${f(g.contrast)} + 0.5, 0.0, 1.0);
    c = mix(vec3(lum(c)), c, ${f(g.saturation)}); float l = clamp(lum(c), 0.0, 1.0); c += ${v(g.shadows)} * (1.0 - l) + ${v(g.highlights)} * l;
    c = ${f(g.fade)} + c * ${f(1 - g.fade)}; return re(clamp(c, 0.0, 1.0), s.a);`,
}));

/** The same math as the shader, for drawing swatches. Channels are 0..1. */
export function applyGrade(g: Grade, rgb: RGB): [number, number, number] {
  const clamp = (x: number) => Math.min(1, Math.max(0, x)), lum = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  const a = rgb.map((x) => clamp((clamp(x) ** g.gamma - 0.5) * g.contrast + 0.5)), l0 = lum(a);
  const b = a.map((x) => l0 + (x - l0) * g.saturation), l = clamp(lum(b));
  return b.map((x, i) => clamp(g.fade + (x + g.shadows[i]! * (1 - l) + g.highlights[i]! * l) * (1 - g.fade))) as [number, number, number];
}
export const isFilter = (type: string) => type.startsWith('filter-');
