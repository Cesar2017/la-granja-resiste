import { z } from 'zod';
import { Id, Provisional, Seconds } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';

export const DAMAGE_TYPES = ['physical', 'peck', 'sting', 'blunt', 'acid', 'fire', 'pure'] as const;

/** Esquema de `status-effects.json` (SYSTEMS_SPECIFICATION §11). */
export const StatusDefSchema = z.strictObject({
  id: Id,
  stacking: z.enum(['refresh', 'extend', 'stack_intensity', 'independent', 'max']),
  maxStacks: z.number().int().positive().optional(),
  tickEvery: Seconds.optional(),
  modifiers: z.strictObject({ speedMul: z.number().min(0).max(1).optional() }).optional(),
  dot: z.strictObject({ amount: z.number().positive(), type: z.enum(DAMAGE_TYPES) }).optional(),
  blocksActions: z.boolean().optional(),
  provisional: Provisional,
});

export const StatusFileSchema = z.array(StatusDefSchema).min(1);
export type StatusDefData = z.infer<typeof StatusDefSchema>;

export function crossCheckStatus(defs: readonly StatusDefData[], file = 'status-effects.json'): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Set<string>();
  defs.forEach((d, i) => {
    if (seen.has(d.id)) issues.push({ file, path: `[${i}].id`, code: 'duplicate', message: `el id "${d.id}" está repetido` });
    seen.add(d.id);
    if (d.dot && !d.tickEvery) issues.push({ file, path: `[${i}].tickEvery`, code: 'missing_required', message: `"${d.id}" tiene dot pero no tickEvery` });
    if (d.stacking === 'stack_intensity' && d.maxStacks === undefined) issues.push({ file, path: `[${i}].maxStacks`, code: 'missing_required', message: `"${d.id}" acumula intensidad pero no tiene maxStacks` });
  });
  return issues;
}
