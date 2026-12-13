import type Phaser from 'phaser';
import type { PheromoneField, TrailDir } from '../../game/pheromones';
import type { AntSnapshot, DefenseSnapshot } from '../../game/session';
import type { BoardProjection } from '../projection/BoardProjection';

const DIRS: readonly TrailDir[] = ['W', 'NW', 'SW'];
const ROW_STEP: Record<TrailDir, number> = { W: 0, NW: -1, SW: 1 };
const COLD = { r: 0x2f, g: 0x5d, b: 0x2a };
const WARM = { r: 0xff, g: 0xd2, b: 0x3f };
const HOT = { r: 0xd9, g: 0x2b, b: 0x1f };

/** Intensidad 0–1 de una casilla: lo más fuerte de lo que sale de ella en cualquier dirección. */
export function cellHeat(field: PheromoneField, cell: { row: number; col: number }): number {
  let max = 0;
  for (const dir of DIRS) max = Math.max(max, field.get(cell, dir));
  return Math.min(1, max);
}

/** Color del mapa de calor: verde apagado → amarillo → rojo. */
export function heatColor(heat: number): number {
  const h = Math.max(0, Math.min(1, heat));
  const [a, b, k] = h < 0.5 ? [COLD, WARM, h / 0.5] : [WARM, HOT, (h - 0.5) / 0.5];
  const mix = (x: number, y: number): number => Math.round(x + (y - x) * k);
  return (mix(a.r, b.r) << 16) | (mix(a.g, b.g) << 8) | mix(a.b, b.b);
}

/** Lo que el plano necesita de la partida (solo lectura). */
export interface HeatmapSource {
  readonly field: PheromoneField;
  ants(): readonly AntSnapshot[];
  defenses(): readonly DefenseSnapshot[];
}

/**
 * Plano del granjero (GAME_DESIGN §7.7): vista cenital de la cuadrícula con la feromona como mapa de calor,
 * flechas hacia dónde girará el rastro, las defensas (inicial de su nombre) y las hormigas como puntos.
 * Solo lee la simulación; se dibuja en la zona táctica del mundo y solo se repinta mientras está a la vista.
 */
export class PheromoneHeatmap {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly labels = new Map<string, Phaser.GameObjects.Text>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly src: HeatmapSource,
    private readonly projection: BoardProjection,
    private readonly initialOf: (defId: string) => string,
    private readonly depth = 1,
  ) {
    this.gfx = scene.add.graphics().setDepth(depth);
  }

  render(): void {
    const g = this.gfx;
    const p = this.projection;
    g.clear();
    for (let row = 0; row < p.rows; row++) {
      for (let col = 0; col < p.cols; col++) {
        const r = p.cellRect({ row, col });
        const heat = cellHeat(this.src.field, { row, col });
        g.fillStyle(heatColor(heat), heat > 0.02 ? 0.55 + 0.4 * heat : 0.5);
        g.fillRect(r.x + 1, r.y + 1, r.width - 2, r.height - 2);
      }
    }
    // Flechas: hacia dónde llevan los rastros (recto o en diagonal).
    g.lineStyle(3, 0xffffff, 0.85);
    for (let row = 0; row < p.rows; row++) {
      for (let col = 1; col < p.cols; col++) {
        const from = p.cellToScreen({ row, col });
        for (const dir of DIRS) {
          if (this.src.field.get({ row, col }, dir) < 0.1) continue;
          const to = p.cellToScreen({ row: row + ROW_STEP[dir], col: col - 1 });
          const len = Math.hypot(to.x - from.x, to.y - from.y);
          const ux = (to.x - from.x) / len;
          const uy = (to.y - from.y) / len;
          const ex = from.x + ux * 40;
          const ey = from.y + uy * 40;
          g.lineBetween(from.x + ux * 14, from.y + uy * 14, ex, ey);
          g.lineBetween(ex, ey, ex - ux * 9 - uy * 6, ey - uy * 9 + ux * 6);
          g.lineBetween(ex, ey, ex - ux * 9 + uy * 6, ey - uy * 9 - ux * 6);
        }
      }
    }
    // Defensas.
    const seen = new Set<string>();
    for (const d of this.src.defenses()) {
      const r = p.cellRect({ row: d.row, col: d.col });
      g.fillStyle(0x1d3a18, 0.95);
      g.fillRoundedRect(r.x + 18, r.y + 18, r.width - 36, r.height - 36, 10);
      g.lineStyle(3, 0xf2e6a0, 1);
      g.strokeRoundedRect(r.x + 18, r.y + 18, r.width - 36, r.height - 36, 10);
      const key = `${d.row},${d.col}`;
      seen.add(key);
      let label = this.labels.get(key);
      if (!label) {
        label = this.scene.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '30px', fontStyle: 'bold', color: '#fff8dc' }).setOrigin(0.5).setDepth(this.depth + 1);
        this.labels.set(key, label);
      }
      label.setText(this.initialOf(d.defId)).setPosition(r.x + r.width / 2, r.y + r.height / 2).setVisible(true);
    }
    for (const [key, label] of this.labels) if (!seen.has(key)) label.setVisible(false);
    // Hormigas.
    for (const a of this.src.ants()) {
      const pt = p.worldToScreen({ lane: a.laneVisual, x: a.x });
      g.fillStyle(0x000000, 0.35);
      g.fillCircle(pt.x + 2, pt.y + 3, 9);
      g.fillStyle(0xb02a1a, 1);
      g.fillCircle(pt.x, pt.y, 8);
      g.lineStyle(2, 0xffffff, 0.9);
      g.strokeCircle(pt.x, pt.y, 8);
    }
  }

  setVisible(v: boolean): void {
    this.gfx.setVisible(v);
    if (!v) for (const l of this.labels.values()) l.setVisible(false);
  }

  destroy(): void {
    this.gfx.destroy();
    for (const l of this.labels.values()) l.destroy();
    this.labels.clear();
  }
}
