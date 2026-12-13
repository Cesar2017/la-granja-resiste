import type { CellCoord, Grid } from './Grid';

/** Motivos por los que no se puede colocar un objeto (SYSTEMS_SPECIFICATION §4). */
export type PlacementFailure = 'out_of_bounds' | 'occupied' | 'terrain_forbidden' | 'needs_tag' | 'no_funds' | 'not_in_loadout' | 'cooldown';

export type PlacementResult = { readonly ok: true } | { readonly ok: false; readonly reason: PlacementFailure };

/** Lo que las reglas del tablero necesitan saber de lo que se coloca (el motor no conoce las granjas). */
export interface PlacementSubject {
  readonly tags: readonly string[];
  /** Si se indica, solo estos terrenos valen. */
  readonly allowedTerrain?: readonly string[];
}

const OK: PlacementResult = { ok: true };
const fail = (reason: PlacementFailure): PlacementResult => ({ ok: false, reason });

/**
 * Reglas de colocación que dependen solo del tablero: límites, ocupación, terreno construible y etiquetas que
 * exige el terreno (`surco` → `cultivo`). Los fondos, el equipo del nivel y las esperas los comprueba `game`.
 * Pura y determinista: no modifica nada.
 */
export function checkPlacement(grid: Grid, cell: CellCoord, subject: PlacementSubject): PlacementResult {
  if (!grid.inBounds(cell)) return fail('out_of_bounds');
  if (grid.occupant(cell) !== null) return fail('occupied');
  const terrain = grid.terrain(cell);
  if (!terrain.buildable) return fail('terrain_forbidden');
  if (subject.allowedTerrain && !subject.allowedTerrain.includes(terrain.id)) return fail('terrain_forbidden');
  if (terrain.allowedTags && !terrain.allowedTags.some((t) => subject.tags.includes(t))) return fail('needs_tag');
  return OK;
}
