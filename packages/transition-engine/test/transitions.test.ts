import { expect, it } from 'vitest';
import { getTransition, TRANSITION_CATEGORIES, TRANSITIONS } from '../src';

it('every transition is unique, named and shown in a category', () => {
  expect(new Set(TRANSITIONS.map((t) => t.type)).size).toBe(TRANSITIONS.length);
  expect(new Set(TRANSITIONS.map((t) => t.name)).size).toBe(TRANSITIONS.length);
  for (const t of TRANSITIONS) expect(TRANSITION_CATEGORIES, t.type).toContain(t.category);
  for (const c of TRANSITION_CATEGORIES) expect(TRANSITIONS.some((t) => t.category === c), c).toBe(true);
});
it('offers a direction exactly when the shader uses it', () => {
  for (const t of TRANSITIONS) expect(/u_dir|card\(/.test(t.glsl), t.type).toBe(t.directional);
  expect(getTransition('cube-3d')?.directional).toBe(true);
});
