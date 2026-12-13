import type Phaser from 'phaser';
import type { Grid, CellCoord } from '../../engine/grid/Grid';
import { t } from '../i18n';
import type { BoardProjection } from '../projection/BoardProjection';

const DEPTH = 1000;
const STYLE = { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '13px', color: '#ffffff', backgroundColor: '#00000099' } as const;

/** Overlay de depuración (F1): cuadrícula, coordenadas de casilla y datos del puntero. Crece en cada fase. */
export class DebugOverlay {
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly info: Phaser.GameObjects.Text;
  private on = false;

  constructor(
    scene: Phaser.Scene,
    private readonly grid: Grid,
    private readonly projection: BoardProjection,
  ) {
    this.lines = scene.add.graphics().setDepth(DEPTH).setVisible(false);
    this.lines.lineStyle(1, 0x000000, 0.7);
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const r = projection.cellRect({ row, col });
        this.lines.strokeRect(r.x, r.y, r.width, r.height);
        const label = scene.add.text(r.x + 4, r.y + 3, `${row},${col}`, STYLE).setDepth(DEPTH).setVisible(false);
        this.labels.push(label);
      }
    }
    this.info = scene.add.text(10, 80, '', STYLE).setDepth(DEPTH).setVisible(false);
  }

  get visible(): boolean {
    return this.on;
  }

  toggle(): void {
    this.on = !this.on;
    this.lines.setVisible(this.on);
    this.info.setVisible(this.on);
    for (const l of this.labels) l.setVisible(this.on);
  }

  update(fps: number, pointer: { x: number; y: number }, cell: CellCoord | null, perf: readonly string[] = []): void {
    if (!this.on) return;
    const w = this.projection.screenToWorld(pointer.x, pointer.y);
    const cellText = cell ? `${cell.row},${cell.col} (${this.grid.terrain(cell).id})` : t('debug.none');
    this.info.setText([
      `${t('debug.fps')}: ${fps.toFixed(0)}`,
      `${t('debug.cell')}: ${cellText}`,
      `${t('debug.world')}: ${w.lane.toFixed(2)}, ${w.x.toFixed(2)}`,
      ...perf,
    ]);
  }

  destroy(): void {
    this.lines.destroy();
    this.info.destroy();
    for (const l of this.labels) l.destroy();
    this.labels.length = 0;
  }
}
