import { z } from 'zod';
import { Id, Provisional } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';

/**
 * Esquema de `difficulty.json` (DATA_CONFIGURATION §10). **Solo** admite el presupuesto de las oleadas y los granos iniciales:
 * `strictObject` rechaza cualquier multiplicador de vida o de velocidad (regla canónica del director).
 */
export const DifficultyDefSchema = z.strictObject({
  id: Id,
  waveBudgetMul: z.number().min(0.25).max(3),
  startingGrainsMul: z.number().min(0.25).max(3),
  provisional: Provisional,
});

export const DifficultyFileSchema = z.array(DifficultyDefSchema).min(1);
export type DifficultyDef = z.infer<typeof DifficultyDefSchema>;

export const DEFAULT_DIFFICULTY = 'normal';

/** Ids únicos y una dificultad `normal` que no cambia nada. */
export function crossCheckDifficulty(list: readonly DifficultyDef[]): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Set<string>();
  list.forEach((d, i) => {
    if (seen.has(d.id)) issues.push({ file: 'difficulty.json', path: `[${i}].id`, code: 'duplicate', message: `el id "${d.id}" está repetido` });
    seen.add(d.id);
  });
  const normal = list.find((d) => d.id === DEFAULT_DIFFICULTY);
  if (!normal) issues.push({ file: 'difficulty.json', path: '', code: 'missing_normal', message: `falta la dificultad "${DEFAULT_DIFFICULTY}"` });
  else if (normal.waveBudgetMul !== 1 || normal.startingGrainsMul !== 1) issues.push({ file: 'difficulty.json', path: DEFAULT_DIFFICULTY, code: 'normal_changes_rules', message: 'la dificultad "normal" debe valer 1 y 1' });
  return issues;
}
