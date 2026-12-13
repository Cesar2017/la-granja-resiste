import { z } from 'zod';
import { Id, Provisional, Seconds, Tag } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';
import type { AnimationsFile } from './animations';

/** Comportamientos registrados en `game/ants/behaviors.ts` (cada fase añade los suyos). */
export const KNOWN_BEHAVIORS = ['obrera', 'cortadora', 'alada', 'excavadora', 'acida', 'puente', 'ladrona', 'reina'] as const;

/**
 * Esquema de `ants.json` (DATA_CONFIGURATION §3). Los nombres y descripciones visibles van en `i18n/es.json`
 * (`ant.<id>.name`, `ant.<id>.description`) cuando la interfaz los necesite, no en este archivo.
 */
export const AntDefSchema = z.strictObject({
  id: Id,
  health: z.number().positive(),
  /** Casillas por segundo. */
  speed: z.number().positive(),
  layer: z.enum(['ground', 'air']).default('ground'),
  tags: z.array(Tag).default([]),
  bite: z
    .strictObject({
      damage: z.number().nonnegative(),
      cooldown: Seconds,
      multipliersVsTags: z.record(Tag, z.number()).default({}),
    })
    .optional(),
  granaryDamage: z.number().nonnegative(),
  /** Presupuesto de oleadas. */
  threat: z.number().positive(),
  /** Ids de estados a los que es inmune (p. ej. la reina: `stun`). */
  immunities: z.array(Id).default([]),
  dropsCrumbs: z.number().int().nonnegative().default(1),
  behavior: Id,
  navigation: z.enum(['pheromone', 'straight', 'seek_target']).default('pheromone'),
  leavesTrail: z.boolean().default(false),
  params: z.record(z.string(), z.unknown()).default({}),
  visual: z.strictObject({
    character: Id,
    scale: z.number().positive().default(0.6),
    placeholder: z.boolean().default(false),
  }),
  provisional: Provisional,
});

export const AntsFileSchema = z.array(AntDefSchema).min(1);

export type AntDef = z.infer<typeof AntDefSchema>;

/** Ids únicos, comportamiento registrado y personaje de animación existente. */
export function crossCheckAnts(ants: readonly AntDef[], animations: AnimationsFile | null, file = 'ants.json'): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Set<string>();
  ants.forEach((a, i) => {
    if (seen.has(a.id)) issues.push({ file, path: `[${i}].id`, code: 'duplicate', message: `el id "${a.id}" está repetido` });
    seen.add(a.id);
    if (!(KNOWN_BEHAVIORS as readonly string[]).includes(a.behavior)) {
      issues.push({ file, path: `[${i}].behavior`, code: 'unknown_ref', message: `el comportamiento "${a.behavior}" no está registrado en game/ants/behaviors.ts` });
    }
    if (animations && !(a.visual.character in animations.characters)) {
      issues.push({ file, path: `[${i}].visual.character`, code: 'unknown_ref', message: `el personaje "${a.visual.character}" no existe en animations.json` });
    }
    if (animations && !(a.id in animations.stateClips)) {
      issues.push({ file, path: `[${i}].id`, code: 'unknown_ref', message: `"${a.id}" no tiene stateClips en animations.json` });
    }
  });
  return issues;
}
