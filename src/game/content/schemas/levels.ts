import { z } from 'zod';
import { Id, Provisional, Seconds } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';
import type { AbilityDefData } from './abilities';
import type { AntDef } from './ants';
import type { DefenseDef } from './defenses';

const WeightedAnt = z.strictObject({ antId: Id, weight: z.number().positive().default(1) });
const CountedAnt = z.strictObject({ antId: Id, count: z.number().int().positive() });

/** Carril de aparición: al azar, uno fijo, o (solo avalancha) el de entrada del rastro. */
export const LaneRuleSchema = z.union([z.literal('random'), z.strictObject({ fixed: z.number().int().nonnegative() })]);
export type LaneRule = z.infer<typeof LaneRuleSchema>;

const WaveSegment = z.strictObject({
  type: z.literal('wave'),
  /** Presupuesto de amenaza que se reparte entre el `pool`. */
  budget: z.number().positive(),
  pool: z.array(WeightedAnt).min(1),
  lanes: LaneRuleSchema.default('random'),
  /** Segundos entre una hormiga y la siguiente. */
  spacing: z.number().positive(),
});

const AvalancheSegment = z.strictObject({
  type: z.literal('avalanche'),
  kind: z.enum(['mid', 'final']),
  /** Cantidad = base × un entero en [min, max] [canon 3–4]. */
  multiplier: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  base: z.array(CountedAnt).min(1),
  /** Carriles que cruza el rastro de la avalancha [canon: nivel 1 = 0, nivel 2 = 2]. */
  crossLanes: z.number().int().nonnegative(),
  lane: LaneRuleSchema.default('random'),
});

const CalmSegment = z.strictObject({ type: z.literal('calm'), duration: Seconds });
const BossSegment = z.strictObject({ type: z.literal('boss'), antId: Id, lane: z.number().int().nonnegative() });

export const SegmentSchema = z.discriminatedUnion('type', [WaveSegment, AvalancheSegment, CalmSegment, BossSegment]);
export type Segment = z.infer<typeof SegmentSchema>;
export type WaveSegmentDef = z.infer<typeof WaveSegment>;
export type AvalancheSegmentDef = z.infer<typeof AvalancheSegment>;

/** Esquema de `levels/<id>.json` (DATA_CONFIGURATION §6). El nombre visible va en `i18n/es.json` (`level.<id>.name`). */
export const LevelDefSchema = z.strictObject({
  id: Id,
  /** Escenario (`scenarios.json`): luz, clima y colores del tablero. */
  scenario: Id,
  grid: z.strictObject({ rows: z.number().int().positive(), cols: z.number().int().positive() }).default({ rows: 5, cols: 9 }),
  /** Salud del granero; por defecto `balance.rules.granaryHealth`. */
  granaryHealth: z.number().positive().optional(),
  startGrains: z.number().int().nonnegative().optional(),
  /** Objetos disponibles en el nivel (la «cartera»; el jugador lleva `loadoutSize`) y poderes. */
  defenses: z.array(Id).min(1),
  /** Cuántos objetos puede llevar el jugador de la lista `defenses` (la elige en la pantalla de selección). Sin él, todos. */
  loadoutSize: z.number().int().positive().optional(),
  abilities: z.array(Id).default([]),
  script: z.strictObject({ segments: z.array(SegmentSchema).min(1) }),
  provisional: Provisional,
});

export const LevelsFileSchema = z.array(LevelDefSchema).min(1);
export type LevelDef = z.infer<typeof LevelDefSchema>;

/** Ids únicos y referencias a hormigas, objetos y poderes; la avalancha final cierra el guion. */
export function crossCheckLevels(
  levels: readonly LevelDef[],
  ants: readonly AntDef[],
  defenses: readonly DefenseDef[],
  abilities: readonly AbilityDefData[],
): DataIssue[] {
  const issues: DataIssue[] = [];
  const antIds = new Set(ants.map((a) => a.id));
  const defIds = new Set(defenses.map((d) => d.id));
  const abilityIds = new Set(abilities.map((a) => a.id));
  const seen = new Set<string>();
  levels.forEach((lvl, i) => {
    const file = `levels/${lvl.id}.json`;
    if (seen.has(lvl.id)) issues.push({ file, path: `[${i}].id`, code: 'duplicate', message: `el id "${lvl.id}" está repetido` });
    seen.add(lvl.id);
    lvl.defenses.forEach((d, j) => defIds.has(d) || issues.push({ file, path: `defenses[${j}]`, code: 'unknown_ref', message: `el objeto "${d}" no existe en defenses.json` }));
    lvl.abilities.forEach((a, j) => abilityIds.has(a) || issues.push({ file, path: `abilities[${j}]`, code: 'unknown_ref', message: `el poder "${a}" no existe en abilities.json` }));
    const checkAnt = (path: string, id: string): void => {
      if (!antIds.has(id)) issues.push({ file, path, code: 'unknown_ref', message: `la hormiga "${id}" no existe en ants.json` });
    };
    const checkLane = (path: string, rule: LaneRule): void => {
      if (rule !== 'random' && rule.fixed >= lvl.grid.rows) issues.push({ file, path, code: 'out_of_range', message: `el carril ${rule.fixed} no existe (hay ${lvl.grid.rows})` });
    };
    lvl.script.segments.forEach((seg, k) => {
      const at = `script.segments[${k}]`;
      if (seg.type === 'wave') {
        seg.pool.forEach((p, j) => checkAnt(`${at}.pool[${j}].antId`, p.antId));
        checkLane(`${at}.lanes`, seg.lanes);
      } else if (seg.type === 'avalanche') {
        seg.base.forEach((b, j) => checkAnt(`${at}.base[${j}].antId`, b.antId));
        checkLane(`${at}.lane`, seg.lane);
        if (seg.multiplier[0] > seg.multiplier[1]) issues.push({ file, path: `${at}.multiplier`, code: 'inconsistent', message: 'el multiplicador mínimo no puede superar al máximo' });
        if (seg.crossLanes > lvl.grid.rows - 1) issues.push({ file, path: `${at}.crossLanes`, code: 'out_of_range', message: 'el rastro cruza más carriles de los que hay' });
      } else if (seg.type === 'boss') {
        checkAnt(`${at}.antId`, seg.antId);
        if (seg.lane >= lvl.grid.rows) issues.push({ file, path: `${at}.lane`, code: 'out_of_range', message: `el carril ${seg.lane} no existe` });
      }
    });
    const avalanches = lvl.script.segments.filter((s) => s.type === 'avalanche');
    const last = avalanches[avalanches.length - 1];
    if (!last || last.type !== 'avalanche' || last.kind !== 'final') {
      issues.push({ file, path: 'script.segments', code: 'inconsistent', message: 'el nivel debe tener una avalancha final' });
    }
  });
  return issues;
}
