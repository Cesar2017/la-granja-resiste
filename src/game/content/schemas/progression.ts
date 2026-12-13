import { z } from 'zod';
import { Id, Provisional } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';
import type { ProgressionRules } from '../../../engine/progression';
import type { AbilityDefData } from './abilities';
import type { DefenseDef } from './defenses';
import type { LevelDef } from './levels';

const UnlockSetSchema = z.strictObject({
  levels: z.array(Id).default([]),
  defenses: z.array(Id).default([]),
  abilities: z.array(Id).default([]),
});

/**
 * Esquema de `progression.json` (DATA_CONFIGURATION §13): el orden de los niveles, lo que se tiene al empezar y lo que se
 * desbloquea al ganar cada nivel (como en los clásicos de plantas: ganar el nivel 1 da plantas nuevas).
 */
export const ProgressionSchema = z.strictObject({
  levelOrder: z.array(Id).min(1),
  initialUnlocks: UnlockSetSchema,
  unlocks: z.array(z.strictObject({ onComplete: Id, unlock: UnlockSetSchema, provisional: Provisional })),
  provisional: Provisional,
});

export type ProgressionDef = z.infer<typeof ProgressionSchema>;

/** Las reglas tal como las usa el motor de progresión. */
export function toRules(def: ProgressionDef): ProgressionRules {
  return { levelOrder: def.levelOrder, initial: def.initialUnlocks, unlocks: def.unlocks.map((u) => ({ onComplete: u.onComplete, unlock: u.unlock })) };
}

/**
 * Referencias cruzadas: todo id existe; el orden de niveles es exactamente el de los archivos; cada objeto se desbloquea una sola
 * vez; **todo objeto, poder y nivel se puede alcanzar** (si no, quedaría fuera del juego para siempre).
 */
export function crossCheckProgression(
  def: ProgressionDef,
  levels: readonly LevelDef[],
  defenses: readonly DefenseDef[],
  abilities: readonly AbilityDefData[],
): DataIssue[] {
  const file = 'progression.json';
  const issues: DataIssue[] = [];
  const levelIds = new Set(levels.map((l) => l.id));
  const defIds = new Set(defenses.map((d) => d.id));
  const abIds = new Set(abilities.map((a) => a.id));
  const unknown = (path: string, what: string, id: string): number => issues.push({ file, path, code: 'unknown_ref', message: `${what} "${id}" no existe` });

  def.levelOrder.forEach((id, i) => levelIds.has(id) || unknown(`levelOrder[${i}]`, 'el nivel', id));
  for (const l of levels) if (!def.levelOrder.includes(l.id)) issues.push({ file, path: 'levelOrder', code: 'missing_required', message: `falta el nivel "${l.id}" en levelOrder` });
  if (new Set(def.levelOrder).size !== def.levelOrder.length) issues.push({ file, path: 'levelOrder', code: 'duplicate', message: 'levelOrder repite un nivel' });

  const check = (path: string, set: { levels: readonly string[]; defenses: readonly string[]; abilities: readonly string[] }): void => {
    set.levels.forEach((id, i) => def.levelOrder.includes(id) || unknown(`${path}.levels[${i}]`, 'el nivel', id));
    set.defenses.forEach((id, i) => defIds.has(id) || unknown(`${path}.defenses[${i}]`, 'el objeto', id));
    set.abilities.forEach((id, i) => abIds.has(id) || unknown(`${path}.abilities[${i}]`, 'el poder', id));
  };
  check('initialUnlocks', def.initialUnlocks);
  const seenOn = new Set<string>();
  def.unlocks.forEach((u, i) => {
    if (!def.levelOrder.includes(u.onComplete)) unknown(`unlocks[${i}].onComplete`, 'el nivel', u.onComplete);
    if (seenOn.has(u.onComplete)) issues.push({ file, path: `unlocks[${i}].onComplete`, code: 'duplicate', message: `el nivel "${u.onComplete}" ya tiene un bloque de desbloqueos` });
    seenOn.add(u.onComplete);
    check(`unlocks[${i}].unlock`, u.unlock);
  });

  // Alcanzabilidad: se simula ganar todos los niveles en orden; todo lo que exista debe haberse desbloqueado.
  const got = { levels: new Set(def.initialUnlocks.levels), defenses: new Set(def.initialUnlocks.defenses), abilities: new Set(def.initialUnlocks.abilities) };
  const seenAt = new Map<string, string>();
  const note = (kind: 'defenses' | 'abilities', ids: readonly string[], where: string, path: string): void => {
    for (const id of ids) {
      const first = seenAt.get(`${kind}:${id}`);
      if (first !== undefined) issues.push({ file, path, code: 'duplicate', message: `${kind === 'defenses' ? 'el objeto' : 'el poder'} "${id}" se desbloquea dos veces (${first} y ${where})` });
      else seenAt.set(`${kind}:${id}`, where);
    }
  };
  note('defenses', def.initialUnlocks.defenses, 'initialUnlocks', 'initialUnlocks.defenses');
  note('abilities', def.initialUnlocks.abilities, 'initialUnlocks', 'initialUnlocks.abilities');
  def.unlocks.forEach((u, i) => {
    note('defenses', u.unlock.defenses, u.onComplete, `unlocks[${i}].unlock.defenses`);
    note('abilities', u.unlock.abilities, u.onComplete, `unlocks[${i}].unlock.abilities`);
  });
  for (const levelId of def.levelOrder) {
    if (!got.levels.has(levelId)) issues.push({ file, path: 'levelOrder', code: 'unreachable', message: `el nivel "${levelId}" no se desbloquea nunca (ni al empezar ni ganando otro)` });
    const u = def.unlocks.find((x) => x.onComplete === levelId);
    if (!u) continue;
    u.unlock.levels.forEach((x) => got.levels.add(x));
    u.unlock.defenses.forEach((x) => got.defenses.add(x));
    u.unlock.abilities.forEach((x) => got.abilities.add(x));
  }
  for (const d of defenses) if (!got.defenses.has(d.id)) issues.push({ file, path: 'unlocks', code: 'unreachable', message: `el objeto "${d.id}" no se desbloquea nunca` });
  for (const a of abilities) if (!got.abilities.has(a.id)) issues.push({ file, path: 'unlocks', code: 'unreachable', message: `el poder "${a.id}" no se desbloquea nunca` });
  return issues;
}
