import { z } from 'zod';
import { effectSchema, newId, type EffectInstance } from '@ove/shared-types';
import { getEffect } from './library';

const presetSchema = z.object({ kind: z.literal('ove-effect-preset'), version: z.literal(1), id: z.string(), name: z.string().min(1).max(100), effects: z.array(effectSchema).min(1).max(64) });
export type EffectPreset = z.infer<typeof presetSchema>;

export const createPreset = (name: string, effects: EffectInstance[]): EffectPreset => ({ kind: 'ove-effect-preset', version: 1, id: newId(), name, effects: structuredClone(effects) });

export function parsePreset(json: string): EffectPreset {
  const p = presetSchema.parse(JSON.parse(json));
  const unknown = p.effects.find((e) => !getEffect(e.type));
  if (unknown) throw new Error(`Preset uses an unknown effect: ${unknown.type}`);
  return p;
}
/** Fresh ids so one preset can be applied many times. */
export const instantiatePreset = (p: EffectPreset): EffectInstance[] => p.effects.map((e) => ({ ...structuredClone(e), id: newId() }));
