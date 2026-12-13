import { z } from 'zod';
import { Id, Provisional, Seconds, Tag } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';
import type { AnimationsFile } from './animations';

/** Comportamientos del catálogo (SYSTEMS_SPECIFICATION §9). Los registrados hoy están en `game/defenses/behaviors.ts`. */
export const DEFENSE_BEHAVIOR_IDS = ['producer', 'wall', 'melee', 'lane_shooter', 'aura', 'trap', 'catapult', 'chalk', 'pouncer', 'pusher', 'scare', 'thorns', 'explode'] as const;
export type DefenseBehaviorId = (typeof DEFENSE_BEHAVIOR_IDS)[number];

/** Los que ya tienen código registrado (`game/defenses/behaviors.ts`); cada fase añade los suyos. Desde la Fase 5 están los 10; `scare` (espantapájaros) llega en la Fase 8. */
export const IMPLEMENTED_DEFENSE_BEHAVIORS = DEFENSE_BEHAVIOR_IDS;
export type ImplementedDefenseBehavior = (typeof IMPLEMENTED_DEFENSE_BEHAVIORS)[number];

/** Costes de la hoja de diseño [canon]: cambiarlos exige un ADR citado en `canonOverride`. */
export const CANON_COSTS: Readonly<Record<string, number>> = {
  molino_viento: 50,
  fardo_paja: 25,
  espantapajaros: 75,
  gallina: 100,
  panal_abejas: 125,
  aspersor: 100,
  charco_barro: 50,
  trampa_miel: 75,
  catapulta_calabazas: 175,
  linea_tiza: 40,
  gato_granero: 150,
  ventilador_establo: 125,
};

/**
 * Esquema de `defenses.json` (DATA_CONFIGURATION §4). Nombre y descripción visibles: `i18n/es.json`
 * (`defense.<id>.name`, `defense.<id>.description`). `upgrades` y `evolutions` son Futuro: se aceptan y se ignoran.
 */
export const DefenseDefSchema = z.strictObject({
  id: Id,
  cost: z.number().int().positive(),
  /** Sin vida = ni bloquea ni recibe daño (tiza, trampas). */
  health: z.number().positive().optional(),
  /** Armadura: fracción del daño que absorbe (0.3 = −30 %), de 0 a 0.9. Vale para todo tipo de daño salvo `pure` y `heal`. */
  armor: z.number().min(0).max(0.9).default(0),
  tags: z.array(Tag).default([]),
  /** Detiene a las hormigas terrestres que llegan a su casilla (requiere `health`). */
  blocks: z.boolean().default(false),
  behavior: z.enum(DEFENSE_BEHAVIOR_IDS),
  params: z.record(z.string(), z.unknown()).default({}),
  placement: z.strictObject({ allowedTerrain: z.array(Id).optional() }).default({}),
  upgrades: z.array(z.unknown()).default([]),
  evolutions: z.array(z.unknown()).default([]),
  visual: z.strictObject({ character: Id, icon: z.string().min(1) }),
  sfx: z.record(z.string(), z.string()).default({}),
  /** Id del ADR que autoriza apartarse del coste canónico. */
  canonOverride: z.string().regex(/^ADR-\d+$/).optional(),
  /** Tiempo mínimo entre colocaciones del mismo objeto (s). 0 = sin espera. */
  placeCooldown: Seconds.default(0),
  provisional: Provisional,
});

export const DefensesFileSchema = z.array(DefenseDefSchema).min(1);

export type DefenseDef = z.infer<typeof DefenseDefSchema>;

/** Ids únicos, coste canónico, `blocks` con vida y personaje de animación existente. */
export function crossCheckDefenses(defs: readonly DefenseDef[], animations: AnimationsFile | null, file = 'defenses.json'): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Set<string>();
  defs.forEach((d, i) => {
    if (seen.has(d.id)) issues.push({ file, path: `[${i}].id`, code: 'duplicate', message: `el id "${d.id}" está repetido` });
    seen.add(d.id);
    const canon = CANON_COSTS[d.id];
    if (canon !== undefined && canon !== d.cost && d.canonOverride === undefined) {
      issues.push({ file, path: `[${i}].cost`, code: 'canon_mismatch', message: `el coste de "${d.id}" es ${d.cost} pero el canon es ${canon} (usa canonOverride con un ADR para cambiarlo)` });
    }
    if (!(IMPLEMENTED_DEFENSE_BEHAVIORS as readonly string[]).includes(d.behavior)) {
      issues.push({ file, path: `[${i}].behavior`, code: 'unknown_ref', message: `el comportamiento "${d.behavior}" aún no está registrado en game/defenses/behaviors.ts` });
    }
    if (d.behavior === 'producer') {
      for (const key of ['every', 'amount']) {
        const v = d.params[key];
        if (typeof v !== 'number' || !(v > 0)) issues.push({ file, path: `[${i}].params.${key}`, code: 'missing_required', message: `"${d.id}" (producer) necesita params.${key} > 0` });
      }
    }
    if (d.blocks && d.health === undefined) {
      issues.push({ file, path: `[${i}].blocks`, code: 'inconsistent', message: `"${d.id}" bloquea pero no tiene health` });
    }
    if (animations && !(d.visual.character in animations.characters)) {
      issues.push({ file, path: `[${i}].visual.character`, code: 'unknown_ref', message: `el personaje "${d.visual.character}" no existe en animations.json` });
    }
  });
  return issues;
}
