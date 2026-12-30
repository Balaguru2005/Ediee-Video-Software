import { expect, it } from 'vitest';
import { effectSchema } from '@ove/shared-types';
import { applyGrade, createEffect, createPreset, EFFECTS, FILTERS, instantiatePreset, parseCube, parsePreset } from '../src';

it('every effect creates a valid instance with in-range defaults', () => {
  expect(new Set(EFFECTS.map((e) => e.type)).size).toBe(EFFECTS.length);
  for (const e of EFFECTS) {
    effectSchema.parse(createEffect(e.type));
    for (const p of e.params) expect(p.default >= p.min && p.default <= p.max).toBe(true);
  }
});
it('parses cube LUTs and rejects broken ones', () => {
  const rows = Array.from({ length: 8 }, (_, i) => `${i & 1} ${(i >> 1) & 1} ${i >> 2}`).join('\n');
  expect(parseCube(`TITLE "x"\nLUT_3D_SIZE 2\n${rows}`).data[3]).toBe(1);
  expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0')).toThrow(/incomplete/);
  expect(() => parseCube('LUT_1D_SIZE 2')).toThrow(/1D/);
  expect(() => parseCube(`LUT_3D_SIZE 2\n${rows.replace('1', 'x1')}`)).toThrow();
});
it('presets round-trip with fresh ids', () => {
  const p = createPreset('Look', [createEffect('sepia')]), q = parsePreset(JSON.stringify(p));
  expect(instantiatePreset(q)[0]!.id).not.toBe(p.effects[0]!.id);
  expect(() => parsePreset(JSON.stringify({ ...p, effects: [{ ...p.effects[0], type: 'nope' }] }))).toThrow(/unknown effect/);
});
it('filter swatches use sane colors and black-and-white filters remove color', () => {
  for (const f of FILTERS) for (const v of applyGrade(f.grade, [0.9, 0.4, 0.1])) expect(v >= 0 && v <= 1).toBe(true);
  const [r, g, b] = applyGrade(FILTERS.find((f) => f.name === 'Charcoal')!.grade, [0.9, 0.4, 0.1]);
  expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(1e-9);
});
