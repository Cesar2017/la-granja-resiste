import { GameError } from '../core/errors';
import type { EntityId } from '../world/EntityId';

/** Casilla lógica. row = carril 0..rows-1 (arriba→abajo); col 0 = junto al granero. */
export interface CellCoord {
  readonly row: number;
  readonly col: number;
}

/** Definición de terreno (viene de terrain.json; el esquema zod llega en la tarea 3). */
export interface TerrainDef {
  readonly id: string;
  readonly buildable: boolean;
  readonly walkable: boolean;
  readonly allowedTags?: readonly string[];
  readonly slow?: { readonly magnitude: number; readonly source: 'terrain' };
  readonly visual: string;
}

export type NeighborMode = '4' | '8';

export const cellEquals = (a: CellCoord, b: CellCoord): boolean => a.row === b.row && a.col === b.col;

// Orden fijo (determinista): N, S, O, E y luego diagonales.
const DIRS_4: ReadonlyArray<readonly [number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIRS_8: ReadonlyArray<readonly [number, number]> = [...DIRS_4, [-1, -1], [-1, 1], [1, -1], [1, 1]];

/**
 * Cuadrícula lógica de la partida: terreno por casilla y ocupante. No conoce píxeles (eso es BoardProjection).
 * x continuo: 0 = borde del granero, `cols` = borde del nido.
 */
export class Grid {
  private readonly terrainIds: string[];
  private readonly occupants: Array<EntityId | null>;
  private readonly defs = new Map<string, TerrainDef>();

  constructor(
    readonly rows: number,
    readonly cols: number,
    terrains: readonly TerrainDef[],
    private readonly defaultTerrain: string,
  ) {
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1) {
      throw new GameError('grid/bad_size', 'Tamaño de cuadrícula inválido', { rows, cols });
    }
    for (const t of terrains) this.defs.set(t.id, t);
    if (!this.defs.has(defaultTerrain)) {
      throw new GameError('grid/unknown_terrain', `Terreno por defecto desconocido: ${defaultTerrain}`);
    }
    this.terrainIds = new Array<string>(rows * cols).fill(defaultTerrain);
    this.occupants = new Array<EntityId | null>(rows * cols).fill(null);
  }

  inBounds(c: CellCoord): boolean {
    return Number.isInteger(c.row) && Number.isInteger(c.col) && c.row >= 0 && c.row < this.rows && c.col >= 0 && c.col < this.cols;
  }

  terrain(c: CellCoord): TerrainDef {
    const id = this.terrainIds[this.indexOf(c)] ?? this.defaultTerrain;
    const def = this.defs.get(id);
    if (!def) throw new GameError('grid/unknown_terrain', `Terreno desconocido: ${id}`);
    return def;
  }

  setTerrain(c: CellCoord, terrainId: string): void {
    if (!this.defs.has(terrainId)) throw new GameError('grid/unknown_terrain', `Terreno desconocido: ${terrainId}`);
    this.terrainIds[this.indexOf(c)] = terrainId;
  }

  occupant(c: CellCoord): EntityId | null {
    return this.occupants[this.indexOf(c)] ?? null;
  }

  /** Solo debe llamarlo el servicio de colocación. */
  setOccupant(c: CellCoord, id: EntityId | null): void {
    this.occupants[this.indexOf(c)] = id;
  }

  /** Vecinos dentro de los límites, en orden fijo. */
  neighbors(c: CellCoord, mode: NeighborMode = '4'): CellCoord[] {
    const out: CellCoord[] = [];
    for (const [dr, dc] of mode === '4' ? DIRS_4 : DIRS_8) {
      const n = { row: c.row + dr, col: c.col + dc };
      if (this.inBounds(n)) out.push(n);
    }
    return out;
  }

  /** Columna que contiene la coordenada x continua, limitada a [0, cols-1]. */
  cellAtX(x: number): number {
    return Math.min(this.cols - 1, Math.max(0, Math.floor(x)));
  }

  private indexOf(c: CellCoord): number {
    if (!this.inBounds(c)) throw new GameError('grid/out_of_bounds', 'Casilla fuera de la cuadrícula', { row: c.row, col: c.col });
    return c.row * this.cols + c.col;
  }
}
