import { LateralProjection } from './LateralProjection';
import { BASE_WIDTH } from './boardLayout';

/** Las capas tácticas viven en otra zona del mundo de Phaser (ADR-011): la cámara principal nunca las ve. */
export const TACTICAL_ORIGIN_X = 4000;
/** Alto de la barra superior del HUD: el plano ocupa el resto de la pantalla. */
export const PLANNER_TOP = 70;
const CELL = 96;

/** Proyección cenital del Plano del granjero: casillas cuadradas, mismo sentido (granero a la izquierda). */
export function createTopDownProjection(rows: number, cols: number): LateralProjection {
  return new LateralProjection({
    rows,
    cols,
    cellWidth: CELL,
    laneHeight: CELL,
    originX: TACTICAL_ORIGIN_X + (BASE_WIDTH - cols * CELL) / 2,
    originY: PLANNER_TOP + 70,
  });
}
