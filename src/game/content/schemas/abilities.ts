import { z } from 'zod';
import { Id, Provisional, Seconds } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';

export const ABILITY_EFFECT_IDS = ['global_status', 'pheromone_clear', 'producer_multiplier', 'lane_sweep', 'move_defense'] as const;

/** Esperas de la hoja de diseño [canon] (GAME_DESIGN §7): cambiarlas exige un ADR en `canonOverride`. */
export const CANON_COOLDOWNS: Readonly<Record<string, number>> = {
  lluvia: 60,
  gallo_amanecer: 45,
  perro_pastor: 90,
  humo_fogon: 50,
  cosecha: 70,
  mano_abuela: 30,
};

/** Esquema de `abilities.json` (DATA_CONFIGURATION §5). Nombre y descripción: `i18n/es.json` (`ability.<id>.*`). */
export const AbilityDefSchema = z.strictObject({
  id: Id,
  cooldown: Seconds,
  /** Espera que queda al empezar (por defecto la mitad, [prov]). */
  initialCooldown: Seconds.optional(),
  targeting: z.enum(['none', 'lane', 'cell', 'defense_then_cell']),
  effect: z.enum(ABILITY_EFFECT_IDS),
  params: z.record(z.string(), z.unknown()).default({}),
  visual: z.strictObject({ icon: z.string().min(1) }),
  canonOverride: z.string().regex(/^ADR-\d+$/).optional(),
  provisional: Provisional,
});

export const AbilitiesFileSchema = z.array(AbilityDefSchema).min(1);
export type AbilityDefData = z.infer<typeof AbilityDefSchema>;

const NEEDS: Readonly<Record<string, { targeting: string; keys: readonly string[] }>> = {
  global_status: { targeting: 'none', keys: ['status', 'duration'] },
  pheromone_clear: { targeting: 'none', keys: [] },
  producer_multiplier: { targeting: 'none', keys: ['multiplier', 'duration'] },
  lane_sweep: { targeting: 'lane', keys: [] },
  move_defense: { targeting: 'defense_then_cell', keys: [] },
};

export function crossCheckAbilities(defs: readonly AbilityDefData[], statusIds: ReadonlySet<string>, file = 'abilities.json'): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Set<string>();
  defs.forEach((d, i) => {
    if (seen.has(d.id)) issues.push({ file, path: `[${i}].id`, code: 'duplicate', message: `el id "${d.id}" está repetido` });
    seen.add(d.id);
    const canon = CANON_COOLDOWNS[d.id];
    if (canon !== undefined && canon !== d.cooldown && d.canonOverride === undefined) {
      issues.push({ file, path: `[${i}].cooldown`, code: 'canon_mismatch', message: `la espera de "${d.id}" es ${d.cooldown} s pero el canon es ${canon} s (usa canonOverride con un ADR para cambiarla)` });
    }
    const need = NEEDS[d.effect];
    if (need && need.targeting !== d.targeting) {
      issues.push({ file, path: `[${i}].targeting`, code: 'inconsistent', message: `el efecto "${d.effect}" necesita targeting "${need.targeting}"` });
    }
    for (const key of need?.keys ?? []) {
      if (d.params[key] === undefined) issues.push({ file, path: `[${i}].params.${key}`, code: 'missing_required', message: `"${d.id}" (${d.effect}) necesita params.${key}` });
    }
    const status = d.params.status;
    if (d.effect === 'global_status' && typeof status === 'string' && !statusIds.has(status)) {
      issues.push({ file, path: `[${i}].params.status`, code: 'unknown_ref', message: `el estado "${status}" no existe en status-effects.json` });
    }
    if (d.initialCooldown !== undefined && d.initialCooldown > d.cooldown) {
      issues.push({ file, path: `[${i}].initialCooldown`, code: 'inconsistent', message: 'initialCooldown no puede superar cooldown' });
    }
  });
  return issues;
}
