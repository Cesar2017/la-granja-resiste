import type Phaser from 'phaser';
import type { CellCoord } from '../../engine/grid/Grid';
import type { PlacementController, PlacementState } from '../../game/input/PlacementController';
import type { DefenseSnapshot } from '../../game/session';
import { t, type TextKey } from '../i18n';
import { createButton, type Button } from './Button';
import type { UiBlocker } from './UiBlocker';

const DEPTH = 900;
const PANEL = { x: 1010, y: 80, width: 250, height: 132 } as const;
const ZONE_ID = 'inspect/panel';

/**
 * Panel de la defensa seleccionada: nombre, vida y el botón «Retirar» (REMOVE_OBJECT). Solo se ve mientras la
 * inspección está abierta y se actualiza con cada cambio del controlador.
 */
export class InspectPanel {
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly detail: Phaser.GameObjects.Text;
  private readonly remove: Button;
  private readonly offController: () => void;
  private visible = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly controller: PlacementController,
    private readonly blocker: UiBlocker,
    private readonly defenseAt: (cell: CellCoord) => DefenseSnapshot | null,
  ) {
    const cx = PANEL.x + PANEL.width / 2;
    this.bg = scene.add.rectangle(cx, PANEL.y + PANEL.height / 2, PANEL.width, PANEL.height, 0x1d3a18, 0.92).setStrokeStyle(3, 0xf2e6a0, 0.8).setDepth(DEPTH);
    this.title = scene.add.text(PANEL.x + 12, PANEL.y + 10, '', { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#fff8dc', fontStyle: 'bold' }).setDepth(DEPTH + 1);
    this.detail = scene.add.text(PANEL.x + 12, PANEL.y + 40, '', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#e8e0b8' }).setDepth(DEPTH + 1);
    this.remove = createButton(scene, cx, PANEL.y + PANEL.height - 28, t('inspect.remove'), () => controller.removeInspected(), { width: 200, height: 40, fontSize: 18 });
    for (const o of this.remove.objects) (o as Phaser.GameObjects.Text).setDepth(DEPTH + 1);
    this.offController = controller.onChange((s) => this.refresh(s));
    this.refresh(controller.current);
  }

  /** Repinta los datos (la vida cambiará con el combate de la Fase 5). */
  update(): void {
    if (this.visible) this.refresh(this.controller.current);
  }

  destroy(): void {
    this.offController();
    this.blocker.remove(ZONE_ID);
    this.bg.destroy();
    this.title.destroy();
    this.detail.destroy();
    this.remove.destroy();
  }

  private refresh(s: PlacementState): void {
    const def = s.inspected ? this.defenseAt(s.inspected) : null;
    this.visible = def !== null;
    for (const o of [this.bg, this.title, this.detail, ...this.remove.objects]) (o as Phaser.GameObjects.Components.Visible & Phaser.GameObjects.GameObject).setVisible(this.visible);
    if (this.visible) this.blocker.set(ZONE_ID, PANEL);
    else this.blocker.remove(ZONE_ID);
    if (!def) return;
    this.title.setText(t(`defense.${def.defId}.name` as TextKey));
    this.detail.setText(def.maxHp > 0 ? `${t('inspect.health')}: ${Math.ceil(def.hp)} / ${def.maxHp}` : t('inspect.indestructible'));
  }
}
