import { z } from 'zod';
import { Id, Provisional } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';

/** Estadísticas acumuladas que puede mirar un logro (las actualiza `ProgressService.recordWin`). */
export const KNOWN_STATS = ['wins', 'antsDefeated', 'crumbs', 'flawlessWins', 'threeStarWins', 'levelsWon'] as const;

/** Esquema de `achievements.json`: condición = una estadística y un umbral (SYSTEMS_SPECIFICATION §14). El nombre va en `i18n`. */
export const AchievementDefSchema = z.strictObject({
  id: Id,
  stat: z.enum(KNOWN_STATS),
  gte: z.number().positive(),
  provisional: Provisional,
});

export const AchievementsFileSchema = z.array(AchievementDefSchema);
export type AchievementDef = z.infer<typeof AchievementDefSchema>;

export function crossCheckAchievements(list: readonly AchievementDef[]): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Set<string>();
  list.forEach((a, i) => {
    if (seen.has(a.id)) issues.push({ file: 'achievements.json', path: `[${i}].id`, code: 'duplicate', message: `el id "${a.id}" está repetido` });
    seen.add(a.id);
  });
  return issues;
}
