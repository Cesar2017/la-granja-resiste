import type Phaser from 'phaser';
import type { BoardProjection } from '../projection/BoardProjection';
import { TEXTURES } from '../textures/generateTextures';
import { AntView, type WalkStyle } from '../views/AntView';
import type { PuppetDeps } from '../views/PuppetView';

/** Orden de la hoja base. */
export const PARADE_ANTS = ['obrera', 'soldado', 'cortadora', 'alada', 'excavadora', 'acida', 'puente', 'ladrona', 'reina'] as const;

const SPEED_PX = 36; // velocidad de referencia (ritmo 1)
const DEPTH_BASE = 40;

interface Walker {
  readonly view: AntView;
  readonly lane: number;
  readonly speedMul: number;
  readonly shadow: Phaser.GameObjects.Image | null;
  x: number;
}

/**
 * Demostración de la Fase 2: las 9 hormigas cruzan el tablero con su animación. NO es simulación:
 * se sustituye por las hormigas reales en la Fase 3. Solo se crea en modo depuración.
 */
export class AntParade {
  private readonly walkers: Walker[] = [];
  private readonly left: number;
  private readonly right: number;

  constructor(
    deps: PuppetDeps,
    private readonly projection: BoardProjection,
    style: WalkStyle,
  ) {
    const board = projection.boardRect;
    this.left = board.x - 70;
    this.right = board.x + board.width + 70;
    const span = this.right - this.left;
    PARADE_ANTS.forEach((id, i) => {
      const lane = i % projection.rows;
      const speedMul = 0.8 + ((i * 3) % 5) * 0.1;
      const view = new AntView(deps, id, { phase: i * 0.07 });
      view.setWalkStyle(style);
      view.setSpeedMul(speedMul);
      const shadow = id === 'alada' ? deps.scene.add.image(0, 0, TEXTURES.shadow) : null;
      const walker: Walker = { view, lane, speedMul, shadow, x: this.right - ((i * 0.37 * span) % span) };
      this.walkers.push(walker);
      this.place(walker);
    });
  }

  /** `dt` en segundos. */
  update(dt: number): void {
    const span = this.right - this.left;
    for (const w of this.walkers) {
      w.x -= SPEED_PX * w.speedMul * dt;
      if (w.x < this.left) w.x += span;
      this.place(w);
    }
  }

  destroy(): void {
    for (const w of this.walkers) {
      w.view.destroy();
      w.shadow?.destroy();
    }
    this.walkers.length = 0;
  }

  private place(w: Walker): void {
    const lane = this.projection.worldToScreen({ lane: w.lane, x: 0 });
    const feetY = lane.y + 26;
    w.view.setPosition(w.x, feetY);
    w.view.setDepth(DEPTH_BASE + w.lane);
    w.shadow?.setPosition(w.x, feetY).setDepth(DEPTH_BASE + w.lane - 0.5);
  }
}
