import { LateralProjection } from './LateralProjection';

/** Resolución base del juego; Phaser la escala con Scale.FIT (1280×720, 1920×1080…). */
export const BASE_WIDTH = 1280;
export const BASE_HEIGHT = 720;

const CELL_WIDTH = 120;
/** Escala vertical de los carriles en la vista lateral 2.5D (SYSTEMS_SPECIFICATION §16). */
const LANE_SCALE = 0.62;

/** Proyección estándar del tablero centrado bajo la barra superior. Valores visuales provisionales. */
export function createBoardProjection(rows: number, cols: number): LateralProjection {
  // Entero para que las casillas encajen sin costuras de medio píxel.
  const laneHeight = Math.round(CELL_WIDTH * LANE_SCALE);
  return new LateralProjection({
    rows,
    cols,
    cellWidth: CELL_WIDTH,
    laneHeight,
    originX: (BASE_WIDTH - cols * CELL_WIDTH) / 2,
    originY: 230,
  });
}
