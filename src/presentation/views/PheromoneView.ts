import type Phaser from 'phaser';
import type { PheromoneField, TrailDir } from '../../game/pheromones';
import type { BoardProjection } from '../projection/BoardProjection';

/** Bajo las hormigas (que usan `projection.depthOf`, desde 100) y sobre el tablero. */
const DEPTH = 60;
/** Por debajo de este valor la huella no se dibuja (casi evaporada). */
const MIN_VISIBLE = 0.04;
const COLOR = 0xffd23f;
const DIRS: readonly TrailDir[] = ['W', 'NW', 'SW'];
const ROW_STEP: Record<TrailDir, number> = { W: 0, NW: -1, SW: 1 };
/** Posición de los puntos a lo largo del tramo (de 0 = centro de la casilla a 1 = centro de la siguiente). */
const DOT_AT = [0.15, 0.4, 0.65, 0.9] as const;

/**
 * Dibuja el campo de feromonas como un punteado brillante: cada casilla con valor en una dirección muestra un
 * tramo desde su centro hasta el centro de la casilla siguiente (recto o en diagonal). El jugador ve así hacia
 * dónde girará la columna ANTES de que lo haga. Solo lee el campo; se repinta cuando la simulación avisa de cambios.
 */
export class PheromoneView {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private dirty = true;

  constructor(
    scene: Phaser.Scene,
    private readonly field: PheromoneField,
    private readonly projection: BoardProjection,
  ) {
    this.gfx = scene.add.graphics().setDepth(DEPTH);
  }

  /** La simulación avisó de que el campo cambió (`pheromone/changed`). */
  invalidate(): void {
    this.dirty = true;
  }

  /** Llamar cada fotograma: repinta solo si hubo cambios. */
  render(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const g = this.gfx;
    g.clear();
    for (let row = 0; row < this.field.rows; row++) {
      for (let col = 0; col < this.field.cols; col++) {
        const from = this.projection.cellToScreen({ row, col });
        for (const dir of DIRS) {
          const v = this.field.get({ row, col }, dir);
          if (v < MIN_VISIBLE) continue;
          const to = this.projection.cellToScreen({ row: row + ROW_STEP[dir], col: col - 1 });
          const strength = Math.min(1, v);
          for (const t of DOT_AT) {
            const x = from.x + (to.x - from.x) * t;
            const y = from.y + (to.y - from.y) * t + 20; // a la altura de las patas
            g.fillStyle(COLOR, 0.12 + 0.18 * strength);
            g.fillCircle(x, y, 6 + 4 * strength); // halo
            g.fillStyle(COLOR, 0.35 + 0.6 * strength);
            g.fillCircle(x, y, 2 + 2 * strength); // núcleo
          }
        }
      }
    }
  }

  destroy(): void {
    this.gfx.destroy();
  }
}
