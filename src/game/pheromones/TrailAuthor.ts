import { GameError } from '../../engine/core/errors';
import type { Rng } from '../../engine/core/Rng';
import type { CellCoord } from '../../engine/grid/Grid';
import type { PheromoneField, TrailDir } from './PheromoneField';

export type TrailKind = 'worker' | 'avalanche' | 'queen' | 'level';

export interface TrailStep {
  readonly c: CellCoord;
  readonly d: TrailDir;
}

/** Rastro "de diseño" con identidad: solo existe para la autoría y para pintar el aviso (la simulación solo ve intensidades). */
export interface Trail {
  readonly id: string;
  readonly cells: readonly TrailStep[];
  readonly intensity: number;
  readonly kind: TrailKind;
}

const MAX_PLAN_TRIES = 32;

/**
 * Genera y escribe rastros de diseño (nivel, avalancha, reina) en el campo de feromonas.
 * `planCrossingPath` usa el RNG con semilla que le pasen: misma semilla, mismo rastro.
 */
export class TrailAuthor {
  constructor(private readonly field: PheromoneField) {}

  /**
   * Escribe el rastro. `add` refuerza lo que ya hay (toma el máximo, no se acumula sin límite);
   * `replace` borra primero todo el campo (la Reina reescribe los rastros).
   */
  author(trail: Trail, mode: 'add' | 'replace'): void {
    if (mode === 'replace') this.field.eraseAll('author');
    for (const step of trail.cells) this.field.raise(step.c, step.d, trail.intensity);
  }

  /**
   * Rastro que parte del lado del nido (última columna) en `fromLane` y cruza `crossLanes` carriles hacia el
   * granero, con un desvío por columna distinta. Si solo cabe hacia un lado, va hacia él; si caben ambos, decide el RNG.
   * `avoid`: casillas que el rastro no debe pisar (se reintenta con otras columnas).
   */
  planCrossingPath(
    fromLane: number,
    crossLanes: number,
    rng: Rng,
    opts: { avoid?: readonly CellCoord[]; intensity?: number; kind?: TrailKind; id?: string } = {},
  ): Trail {
    const { rows, cols } = this.field;
    if (!Number.isInteger(fromLane) || fromLane < 0 || fromLane >= rows) {
      throw new GameError('trail/bad_lane', 'Carril de origen fuera del tablero', { fromLane, rows });
    }
    if (!Number.isInteger(crossLanes) || crossLanes < 0) throw new GameError('trail/bad_cross', 'crossLanes inválido', { crossLanes });
    const upFits = fromLane - crossLanes >= 0;
    const downFits = fromLane + crossLanes < rows;
    if (crossLanes > 0 && !upFits && !downFits) {
      throw new GameError('trail/cannot_cross', 'No caben tantos carriles hacia ningún lado', { fromLane, crossLanes, rows });
    }
    // Columnas con desvío: entre la 1 y la penúltima, para que el rastro tenga tramo recto al principio y al final.
    const usable = cols - 2;
    if (crossLanes > usable) throw new GameError('trail/too_short', 'El tablero no tiene columnas para tantos desvíos', { crossLanes, cols });
    const avoid = new Set((opts.avoid ?? []).map((c) => `${c.row},${c.col}`));

    for (let attempt = 0; attempt < MAX_PLAN_TRIES; attempt++) {
      const sign: -1 | 1 = crossLanes === 0 ? 1 : upFits && downFits ? (rng.next() < 0.5 ? -1 : 1) : upFits ? -1 : 1;
      const pool = Array.from({ length: usable }, (_, i) => cols - 2 - i); // cols-2 … 1
      const shiftCols = new Set<number>();
      for (let k = 0; k < crossLanes; k++) {
        const pick = rng.int(0, pool.length - 1);
        const [col] = pool.splice(pick, 1);
        if (col !== undefined) shiftCols.add(col);
      }
      const cells: TrailStep[] = [];
      let lane = fromLane;
      for (let col = cols - 1; col >= 0; col--) {
        if (shiftCols.has(col)) {
          const d: TrailDir = sign === -1 ? 'NW' : 'SW';
          cells.push({ c: { row: lane, col }, d });
          lane += sign;
        } else {
          cells.push({ c: { row: lane, col }, d: 'W' });
        }
      }
      if (!cells.some((s) => avoid.has(`${s.c.row},${s.c.col}`))) {
        return { id: opts.id ?? `${opts.kind ?? 'level'}:${fromLane}>${lane}`, cells, intensity: opts.intensity ?? 1, kind: opts.kind ?? 'level' };
      }
    }
    throw new GameError('trail/blocked', 'No se encontró un rastro que evite las casillas indicadas', { fromLane, crossLanes });
  }
}
