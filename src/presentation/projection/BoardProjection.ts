import type { CellCoord } from '../../engine/grid/Grid';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Posición lógica continua: `lane` es el índice de carril (fraccionario durante un cambio de carril) y `x` está en casillas. */
export interface WorldPos {
  readonly lane: number;
  readonly x: number;
}

/**
 * Único lugar donde las coordenadas lógicas `(lane, x)` se convierten en píxeles (SKILL §3.6).
 * Los píxeles son del espacio del juego (1280×720 base); Phaser ya escala el puntero a ese espacio con Scale.FIT.
 */
export interface BoardProjection {
  readonly rows: number;
  readonly cols: number;
  /** Rectángulo del tablero en píxeles. */
  readonly boardRect: Rect;
  /** Centro de la casilla. */
  cellToScreen(cell: CellCoord): Point;
  cellRect(cell: CellCoord): Rect;
  /** Casilla bajo un punto, o `null` si está fuera del tablero. */
  screenToCell(px: number, py: number): CellCoord | null;
  worldToScreen(pos: WorldPos): Point;
  screenToWorld(px: number, py: number): WorldPos;
  /** Orden de dibujo: los carriles de abajo tapan a los de arriba. */
  depthOf(lane: number): number;
}
