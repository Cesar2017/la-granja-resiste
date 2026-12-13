import type Phaser from 'phaser';
import type { MatchSession } from '../../game/session';
import { t } from '../i18n';
import type { BoardProjection } from '../projection/BoardProjection';
import { createButton, type Button } from '../ui/Button';
import type { UiBlocker } from '../ui/UiBlocker';

const DEPTH = 1100;
const BUTTON_W = 160;
const BUTTON_H = 34;
const GAP = 10;
const TEXT_STYLE = { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '10px', color: '#ffffff', backgroundColor: '#00000099' } as const;

/**
 * Panel de depuración de la simulación (Fase 3): genera obreras, traza y borra rastros y muestra los valores
 * del campo por casilla. Solo envía comandos `debug` a la sesión; nunca toca el estado directamente.
 */
export class SimPanel {
  private readonly buttons: Button[] = [];
  private readonly values: Phaser.GameObjects.Text[] = [];
  private showValues = false;
  private nextLane = 0;
  private valuesDirty = true;
  private readonly zoneIds: string[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly session: MatchSession,
    private readonly projection: BoardProjection,
    private readonly blocker: UiBlocker,
  ) {
    const board = projection.boardRect;
    const y = board.y + board.height + 60;
    const actions: Array<[string, () => void]> = [
      [t('debug.sim.spawn'), () => this.spawn(1)],
      [t('debug.sim.spawn10'), () => this.spawn(10)],
      [t('debug.sim.trail'), () => this.authorTrail()],
      [t('debug.sim.erase'), () => this.session.enqueue({ type: 'debug', op: { op: 'eraseTrails' } })],
      [t('debug.sim.values'), () => this.toggleValues()],
    ];
    const total = actions.length * BUTTON_W + (actions.length - 1) * GAP;
    let x = board.x + board.width / 2 - total / 2 + BUTTON_W / 2;
    actions.forEach(([label, onClick], i) => {
      const b = createButton(scene, x, y, label, onClick, { width: BUTTON_W, height: BUTTON_H, fontSize: 15 });
      for (const o of b.objects) (o as Phaser.GameObjects.Text).setDepth(DEPTH);
      const id = `debug.sim.${i}`;
      blocker.set(id, b.bounds);
      this.zoneIds.push(id);
      this.buttons.push(b);
      x += BUTTON_W + GAP;
    });
    for (let row = 0; row < projection.rows; row++) {
      for (let col = 0; col < projection.cols; col++) {
        const r = projection.cellRect({ row, col });
        this.values.push(scene.add.text(r.x + 4, r.y + r.height - 16, '', TEXT_STYLE).setDepth(DEPTH).setVisible(false));
      }
    }
    session.events.on('pheromone/changed', () => {
      this.valuesDirty = true;
    });
  }

  /** Cada fotograma: refresca los números del campo solo si está visible y cambió. */
  update(): void {
    if (!this.showValues || !this.valuesDirty) return;
    this.valuesDirty = false;
    const { field } = this.session.ctx;
    let i = 0;
    for (let row = 0; row < field.rows; row++) {
      for (let col = 0; col < field.cols; col++) {
        const c = { row, col };
        const w = field.get(c, 'W');
        const nw = field.get(c, 'NW');
        const sw = field.get(c, 'SW');
        const label = w + nw + sw < 0.005 ? '' : `W${w.toFixed(2)} ↖${nw.toFixed(2)} ↙${sw.toFixed(2)}`;
        this.values[i++]?.setText(label);
      }
    }
  }

  destroy(): void {
    this.buttons.forEach((b) => b.destroy());
    this.buttons.length = 0;
    this.zoneIds.forEach((id) => this.blocker.remove(id));
    this.zoneIds.length = 0;
    this.values.forEach((v) => v.destroy());
    this.values.length = 0;
  }

  private spawn(n: number): void {
    for (let i = 0; i < n; i++) {
      const lane = this.nextLane++ % this.projection.rows;
      this.session.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: 'obrera', lane } });
    }
  }

  private authorTrail(): void {
    const rows = this.projection.rows;
    const fromLane = this.nextLane++ % rows;
    this.session.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane, crossLanes: Math.min(2, rows - 1) } });
  }

  private toggleValues(): void {
    this.showValues = !this.showValues;
    this.valuesDirty = true;
    this.values.forEach((v) => v.setVisible(this.showValues));
  }
}
