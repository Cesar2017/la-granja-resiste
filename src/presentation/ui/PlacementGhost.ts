import type Phaser from 'phaser';
import type { CellCoord } from '../../engine/grid/Grid';
import type { PlacementFailure, PlacementResult } from '../../engine/grid/PlacementRules';
import type { AnimationRegistry } from '../animation/AnimationRegistry';
import { t, type TextKey } from '../i18n';
import type { BoardProjection } from '../projection/BoardProjection';
import { BOARD_SCALE } from '../views/PuppetView';

const DEPTH = 950;
const OK_TINT = 0xb8ffb0;
const BAD_TINT = 0xff8c8c;
const FEET_OFFSET = 30;
const FLASH_MS = 1600;
const REASON_STYLE = { fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffffff', backgroundColor: '#8a1c1cdd', padding: { x: 6, y: 3 } } as const;

/** Texto del motivo por el que no se puede colocar (todo texto visible va en `es.json`). */
export const reasonText = (reason: PlacementFailure): string => t(`placement.reason.${reason}` as TextKey);

/**
 * Fantasma de colocación: el objeto elegido, verde si se puede colocar en la casilla y rojo si no (con el motivo
 * escrito debajo). Pasivo: el escenario le dice dónde está el objetivo cada fotograma.
 */
export class PlacementGhost {
  private readonly image: Phaser.GameObjects.Image;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly reason: Phaser.GameObjects.Text;
  private readonly flashText: Phaser.GameObjects.Text;
  private flashUntil = 0;
  private defId: string | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly projection: BoardProjection,
    private readonly registry: AnimationRegistry,
    private readonly canPlace: (defId: string, cell: CellCoord) => PlacementResult,
  ) {
    this.image = scene.add.image(0, 0, 'granja_base').setScale(BOARD_SCALE).setAlpha(0.7).setDepth(DEPTH).setVisible(false);
    this.frame = scene.add.graphics().setDepth(DEPTH - 1);
    this.reason = scene.add.text(0, 0, '', REASON_STYLE).setOrigin(0.5, 0).setDepth(DEPTH + 1).setVisible(false);
    this.flashText = scene.add.text(0, 0, '', REASON_STYLE).setOrigin(0.5, 1).setDepth(DEPTH + 1).setVisible(false);
  }

  /** Elige el objeto que se dibuja (null = ninguno). */
  setDefense(defId: string | null): void {
    this.defId = defId;
    if (defId === null) {
      this.hide();
      return;
    }
    const ch = this.registry.character(this.registry.characterKeyOf(defId));
    this.image.setTexture(ch.atlas, ch.frame).setScale(ch.boardScale ?? BOARD_SCALE);
  }

  /**
   * `cell`: casilla objetivo (o null si el puntero está fuera del tablero); `free`: dónde dibujar el fantasma cuando
   * no hay casilla (arrastre fuera del tablero). Sin ninguno de los dos, se oculta.
   */
  update(cell: CellCoord | null, free: { x: number; y: number } | null): void {
    const defId = this.defId;
    this.frame.clear();
    this.reason.setVisible(false);
    if (defId === null || (cell === null && free === null)) {
      this.image.setVisible(false);
    } else if (cell === null && free !== null) {
      this.image.setVisible(true).setPosition(free.x, free.y).setTint(0xffffff);
    } else if (cell !== null) {
      const verdict = this.canPlace(defId, cell);
      const r = this.projection.cellRect(cell);
      const c = this.projection.cellToScreen(cell);
      this.image.setVisible(true).setPosition(c.x, c.y + FEET_OFFSET).setTint(verdict.ok ? OK_TINT : BAD_TINT);
      this.frame.lineStyle(3, verdict.ok ? 0x4cd964 : 0xff4d4d, 1).strokeRect(r.x + 2, r.y + 2, r.width - 4, r.height - 4);
      if (!verdict.ok) this.reason.setText(reasonText(verdict.reason)).setPosition(c.x, r.y + r.height + 4).setVisible(true);
    }
    if (this.flashText.visible && this.scene.time.now > this.flashUntil) this.flashText.setVisible(false);
  }

  /** Muestra un momento por qué falló un intento (también si el fantasma no está a la vista, p. ej. al soltar un dedo). */
  flash(reason: PlacementFailure, cell: CellCoord): void {
    const r = this.projection.cellRect(cell);
    this.flashText.setText(reasonText(reason)).setPosition(r.x + r.width / 2, r.y - 4).setVisible(true);
    this.flashUntil = this.scene.time.now + FLASH_MS;
  }

  hide(): void {
    this.image.setVisible(false);
    this.frame.clear();
    this.reason.setVisible(false);
  }

  destroy(): void {
    this.image.destroy();
    this.frame.destroy();
    this.reason.destroy();
    this.flashText.destroy();
  }
}
