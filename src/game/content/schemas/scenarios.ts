import { z } from 'zod';
import { Id, Provisional, Ratio } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';
import type { LevelDef } from './levels';

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'color #rrggbb');

/** Un farol (nivel nocturno): posición en casillas del tablero (fraccionarias) y radio de luz en casillas. */
const Light = z.strictObject({ row: z.number(), col: z.number(), radius: z.number().positive(), color: Color });

/**
 * Esquema de `scenarios.json` (DATA_CONFIGURATION §9, SYSTEMS_SPECIFICATION §19). Sin música ni ambiente de audio todavía
 * (decisión del usuario: sin audio). El nombre visible va en `i18n` (`scenario.<id>.name`).
 */
export const ScenarioDefSchema = z.strictObject({
  id: Id,
  timeOfDay: z.enum(['manana', 'mediodia', 'tarde', 'noche']),
  /** `lluvia` deja la marca `wet` activa toda la partida (charcos llenos, más lentos). */
  weather: z.enum(['despejado', 'lluvia']).default('despejado'),
  lighting: z.strictObject({
    /** Tinte global sobre el mundo y su opacidad (0 = sin tinte). */
    ambientTint: Color,
    ambientAlpha: Ratio,
    lights: z.array(Light).default([]),
  }),
  /** Colores del tablero: dos tonos alternos de pasto, fondo, granero y nido. Provisionales hasta que haya fondos de arte. */
  palette: z.strictObject({ grass: z.tuple([Color, Color]), backdrop: Color, granary: Color, nest: Color }),
  provisional: Provisional,
});

export type ScenarioDef = z.infer<typeof ScenarioDefSchema>;

export const ScenariosFileSchema = z.array(ScenarioDefSchema).min(1).superRefine((list, ctx) => {
  const seen = new Set<string>();
  list.forEach((s, i) => {
    if (seen.has(s.id)) ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `id duplicado: ${s.id}` });
    seen.add(s.id);
  });
});

/** Cada nivel apunta a un escenario que existe. */
export function crossCheckScenarios(levels: readonly LevelDef[], scenarios: readonly ScenarioDef[]): DataIssue[] {
  const ids = new Set(scenarios.map((s) => s.id));
  const issues: DataIssue[] = [];
  levels.forEach((lvl) => {
    if (!ids.has(lvl.scenario)) issues.push({ file: `levels/${lvl.id}.json`, path: 'scenario', code: 'unknown_ref', message: `el escenario "${lvl.scenario}" no existe en scenarios.json` });
  });
  return issues;
}
