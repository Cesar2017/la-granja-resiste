import { z } from 'zod';
import { Id, Provisional } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';
import type { DefenseDef } from './defenses';
import type { LevelDef } from './levels';

const Until = z.discriminatedUnion('type', [
  /** El paso se cumple al colocar ese objeto (o si ya estaba colocado). */
  z.strictObject({ type: z.literal('placed'), defId: Id }),
  /** El paso se cumple pasados estos segundos de partida desde que empieza. */
  z.strictObject({ type: z.literal('seconds'), seconds: z.number().positive() }),
]);

/** Esquema de `tutorial.json`: la guía del nivel indicado, paso a paso. El texto de cada paso es una clave de `i18n`. */
export const TutorialSchema = z.strictObject({
  levelId: Id,
  steps: z.array(z.strictObject({ id: Id, text: z.string().min(1), until: Until })).min(1),
  provisional: Provisional,
});
export type TutorialDef = z.infer<typeof TutorialSchema>;
export type TutorialStep = TutorialDef['steps'][number];

export function crossCheckTutorial(def: TutorialDef, levels: readonly LevelDef[], defenses: readonly DefenseDef[]): DataIssue[] {
  const issues: DataIssue[] = [];
  const level = levels.find((l) => l.id === def.levelId);
  if (!level) issues.push({ file: 'tutorial.json', path: 'levelId', code: 'unknown_ref', message: `el nivel "${def.levelId}" no existe` });
  const ids = new Set(defenses.map((d) => d.id));
  def.steps.forEach((s, i) => {
    if (s.until.type !== 'placed') return;
    if (!ids.has(s.until.defId)) issues.push({ file: 'tutorial.json', path: `steps[${i}].until.defId`, code: 'unknown_ref', message: `el objeto "${s.until.defId}" no existe` });
    else if (level && !level.defenses.includes(s.until.defId)) issues.push({ file: 'tutorial.json', path: `steps[${i}].until.defId`, code: 'not_in_level', message: `"${s.until.defId}" no está en el nivel ${level.id}` });
  });
  return issues;
}
