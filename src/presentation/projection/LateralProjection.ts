import { GameError } from '../../engine/core/errors';
import type { CellCoord } from '../../engine/grid/Grid';
import type { BoardProjection, Point, Rect, WorldPos } from './BoardProjection';

const EPS = 1e-9;

export interface LateralConfig {
  readonly rows: number;
  readonly cols: number;
  readonly cellWidth: number;
  /** Alto de cada carril en píxeles (cellWidth × escala vertical 0.62 en la vista 2.5D). */
  readonly laneHeight: number;
  /** Esquina superior izquierda del tablero. */
  readonly originX: number;
  readonly originY: number;
}

/** Proyección lateral 2.5D: carriles como franjas horizontales. El granero queda a la izquierda (x = 0) y el nido a la derecha. */
export class LateralProjection implements BoardProjection {
  readonly rows: number;
  readonly cols: number;
  readonly boardRect: Rect;

  constructor(private readonly cfg: LateralConfig) {
    if (cfg.rows < 1 || cfg.cols < 1 || !(cfg.cellWidth > 0) || !(cfg.laneHeight > 0)) {
      throw new GameError('projection/bad_config', 'Configuración de proyección inválida', { ...cfg });
    }
    this.rows = cfg.rows;
    this.cols = cfg.cols;
    this.boardRect = { x: cfg.originX, y: cfg.originY, width: cfg.cols * cfg.cellWidth, height: cfg.rows * cfg.laneHeight };
  }

  cellRect(cell: CellCoord): Rect {
    return {
      x: this.cfg.originX + cell.col * this.cfg.cellWidth,
      y: this.cfg.originY + cell.row * this.cfg.laneHeight,
      width: this.cfg.cellWidth,
      height: this.cfg.laneHeight,
    };
  }

  cellToScreen(cell: CellCoord): Point {
    const r = this.cellRect(cell);
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }

  screenToCell(px: number, py: number): CellCoord | null {
    const b = this.boardRect;
    if (px < b.x || py < b.y || px >= b.x + b.width || py >= b.y + b.height) return null;
    // EPS: en la frontera exacta entre casillas el error de coma flotante no debe caer en la casilla anterior.
    return {
      row: Math.min(this.rows - 1, Math.floor((py - b.y) / this.cfg.laneHeight + EPS)),
      col: Math.min(this.cols - 1, Math.floor((px - b.x) / this.cfg.cellWidth + EPS)),
    };
  }

  worldToScreen(pos: WorldPos): Point {
    return {
      x: this.cfg.originX + pos.x * this.cfg.cellWidth,
      y: this.cfg.originY + (pos.lane + 0.5) * this.cfg.laneHeight,
    };
  }

  screenToWorld(px: number, py: number): WorldPos {
    return {
      lane: (py - this.cfg.originY) / this.cfg.laneHeight - 0.5,
      x: (px - this.cfg.originX) / this.cfg.cellWidth,
    };
  }

  depthOf(lane: number): number {
    return 100 + lane * 10;
  }
}
