import type Phaser from 'phaser';
import type { CellCoord, Grid } from '../../engine/grid/Grid';
import type { BoardProjection } from '../projection/BoardProjection';

/** Colores provisionales por `terrain.visual` hasta que lleguen las losetas generadas (Fase 2). */
const TERRAIN_COLORS: Readonly<Record<string, readonly [number, number]>> = {
  pasto: [0x7cc04a, 0x72b542],
  piedra: [0x8d8d8d, 0x8d8d8d],
  charco: [0x4a90c8, 0x4a90c8],
  barro: [0x8a5a2e, 0x8a5a2e],
  surco: [0x6b4a2a, 0x5e4125],
};
const UNKNOWN_COLOR = 0xff00ff;
/** Con lluvia los charcos quedan llenos y más brillantes. */
const WET_COLORS: Readonly<Record<string, readonly [number, number]>> = {
  charco: [0x3b86d6, 0x3b86d6],
  barro: [0x6e4623, 0x6e4623],
};

/** Colores del escenario (provisionales, ya como enteros). */
export interface BoardLook {
  readonly grass: readonly [number, number];
  readonly backdrop: number;
  readonly granary: number;
  readonly nest: number;
}

const DEPTH = { background: 0, terrain: 10, highlight: 20 } as const;

/**
 * Dibuja el tablero a partir del Grid y la proyección. Es una vista pasiva: no cambia el estado de la partida.
 * Solo guarda qué casilla está resaltada o seleccionada.
 */
export class BoardView {
  private readonly staticLayer: Phaser.GameObjects.Graphics;
  private readonly highlightLayer: Phaser.GameObjects.Graphics;
  private hover: CellCoord | null = null;
  private selected: CellCoord | null = null;
  private cursor: CellCoord | null = null;
  private wet = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly grid: Grid,
    private readonly projection: BoardProjection,
    private readonly look?: BoardLook,
  ) {
    this.staticLayer = scene.add.graphics().setDepth(DEPTH.terrain);
    this.highlightLayer = scene.add.graphics().setDepth(DEPTH.highlight);
    this.drawBackground();
    this.drawTerrain();
    this.drawHighlights();
  }

  /** Charcos llenos mientras llueve (redibuja el terreno solo si cambia). */
  setWet(wet: boolean): void {
    if (wet === this.wet) return;
    this.wet = wet;
    this.drawTerrain();
  }

  get hovered(): CellCoord | null {
    return this.hover;
  }

  get selection(): CellCoord | null {
    return this.selected;
  }

  setHover(cell: CellCoord | null): void {
    if (sameCell(cell, this.hover)) return;
    this.hover = cell;
    this.drawHighlights();
  }

  /** Cursor de casillas del teclado (null = oculto). */
  setCursor(cell: CellCoord | null): void {
    if (sameCell(cell, this.cursor)) return;
    this.cursor = cell;
    this.drawHighlights();
  }

  setSelected(cell: CellCoord | null): void {
    if (sameCell(cell, this.selected)) return;
    this.selected = cell;
    this.drawHighlights();
  }

  destroy(): void {
    this.staticLayer.destroy();
    this.highlightLayer.destroy();
  }

  private drawBackground(): void {
    const b = this.projection.boardRect;
    const g = this.scene.add.graphics().setDepth(DEPTH.background);
    g.fillStyle(this.look?.backdrop ?? 0x2f5a28, 1).fillRect(0, 0, this.scene.scale.width, this.scene.scale.height);
    // Granero (izquierda, x = 0) y nido (derecha, x = cols).
    g.fillStyle(this.look?.granary ?? 0xb5483a, 1).fillRect(b.x - 70, b.y - 10, 66, b.height + 20);
    g.fillStyle(this.look?.nest ?? 0x4a3322, 1).fillRect(b.x + b.width + 4, b.y - 10, 66, b.height + 20);
    this.scene.events.once('shutdown', () => g.destroy());
  }

  private drawTerrain(): void {
    const g = this.staticLayer;
    g.clear();
    for (let row = 0; row < this.grid.rows; row++) {
      for (let col = 0; col < this.grid.cols; col++) {
        const cell = { row, col };
        const visual = this.grid.terrain(cell).visual;
        const colors = visual === 'pasto' && this.look ? this.look.grass : ((this.wet ? WET_COLORS[visual] : undefined) ?? TERRAIN_COLORS[visual]);
        const color = colors ? colors[(row + col) % 2] ?? UNKNOWN_COLOR : UNKNOWN_COLOR;
        const r = this.projection.cellRect(cell);
        g.fillStyle(color, 1).fillRect(r.x, r.y, r.width, r.height);
        if (visual === 'surco') {
          g.lineStyle(2, 0x3f2a14, 0.8);
          for (let i = 1; i < 4; i++) g.lineBetween(r.x + 8, r.y + (r.height * i) / 4, r.x + r.width - 8, r.y + (r.height * i) / 4);
        }
      }
    }
    const b = this.projection.boardRect;
    g.lineStyle(2, 0x1d3a18, 0.5).strokeRect(b.x, b.y, b.width, b.height);
  }

  private drawHighlights(): void {
    const g = this.highlightLayer;
    g.clear();
    if (this.hover) {
      const r = this.projection.cellRect(this.hover);
      g.fillStyle(0xffffff, 0.18).fillRect(r.x, r.y, r.width, r.height);
    }
    if (this.selected) {
      const r = this.projection.cellRect(this.selected);
      g.lineStyle(4, 0xffe14d, 1).strokeRect(r.x + 2, r.y + 2, r.width - 4, r.height - 4);
    }
    if (this.cursor) {
      const r = this.projection.cellRect(this.cursor);
      g.lineStyle(4, 0x4dd2ff, 1).strokeRect(r.x + 6, r.y + 6, r.width - 12, r.height - 12);
      g.fillStyle(0x4dd2ff, 0.15).fillRect(r.x + 6, r.y + 6, r.width - 12, r.height - 12);
    }
  }
}

function sameCell(a: CellCoord | null, b: CellCoord | null): boolean {
  if (a === null || b === null) return a === b;
  return a.row === b.row && a.col === b.col;
}
