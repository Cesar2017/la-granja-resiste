import type Phaser from 'phaser';
import type { PlacementController, PlacementState } from '../../game/input/PlacementController';
import type { AnimationRegistry } from '../animation/AnimationRegistry';
import { t, type TextKey } from '../i18n';
import type { Rect } from '../projection/BoardProjection';
import type { UiBlocker } from './UiBlocker';

const DEPTH = 900;
const CARD_W = 116;
const CARD_H = 134;
const GAP = 12;
const TOP = 80;
/** El dedo no debe tapar la casilla: el fantasma y la casilla objetivo van 60 px por encima (INPUT_SYSTEM §7). */
export const TOUCH_DRAG_OFFSET = 60;
/** Distancia (px) desde la que un pulso sobre la tarjeta se considera arrastre. */
const DRAG_THRESHOLD = 8;

interface Card {
  readonly defId: string;
  readonly bounds: Rect;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly objects: Phaser.GameObjects.GameObject[];
  affordable: boolean;
}

export interface DragState {
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly touch: boolean;
}

/**
 * Barra de objetos: una tarjeta por objeto (icono, nombre, coste y tecla). Clic o toque elige/suelta el objeto;
 * arrastrar desde la tarjeta y soltar sobre una casilla lo coloca (con ratón o con el dedo, con desfase de 60 px).
 * Las tarjetas reciben el puntero antes que el tablero (UiBlocker) y solo hablan con el `PlacementController`.
 */
export class Toolbar {
  private readonly cards: Card[] = [];
  private pressed: { defId: string; wasActive: boolean; startX: number; startY: number; dragging: boolean } | null = null;
  private drag: DragState | null = null;
  private readonly offController: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly controller: PlacementController,
    registry: AnimationRegistry,
    private readonly blocker: UiBlocker,
    private readonly callbacks: {
      /** Suelta el arrastre en (x, y) (ya con el desfase táctil aplicado): coloca si hay casilla, cancela si no. */
      drop(defId: string, x: number, y: number): void;
    },
    /** Píxeles que hay que dejar libres a la derecha (la barra de poderes): las tarjetas se estrechan si no caben. */
    reserveRight = 0,
  ) {
    const n = Math.max(1, controller.slots.length);
    const cardW = Math.max(66, Math.min(CARD_W, Math.floor((1280 - 28 - reserveRight) / n) - GAP));
    this.right = 28 + n * (cardW + GAP);
    controller.slots.forEach((defId, i) => {
      const x = 28 + i * (cardW + GAP);
      const bounds: Rect = { x, y: TOP, width: cardW, height: CARD_H };
      const cx = x + cardW / 2;
      const bg = scene.add.rectangle(cx, TOP + CARD_H / 2, cardW, CARD_H, 0x1d3a18, 0.88).setStrokeStyle(3, 0xf2e6a0, 0.6).setDepth(DEPTH).setInteractive({ useHandCursor: true });
      const ch = registry.character(registry.characterKeyOf(defId));
      const frame = scene.textures.getFrame(ch.atlas, ch.frame);
      const iconScale = ch.atlas === 'granja_base' ? 0.42 : Math.min(0.5, (cardW - 12) / frame.width);
      const icon = scene.add.image(cx, TOP + 84, ch.atlas, ch.frame).setScale(iconScale).setDepth(DEPTH + 1);
      const name = scene.add.text(cx, TOP + 92, t(`defense.${defId}.name` as TextKey), { fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: '#fff8dc', align: 'center', wordWrap: { width: cardW - 8 } }).setOrigin(0.5, 0).setDepth(DEPTH + 1);
      const cost = scene.add.text(x + cardW - 8, TOP + 6, String(0), { fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#ffe14d', fontStyle: 'bold' }).setOrigin(1, 0).setDepth(DEPTH + 1);
      const hint = scene.add.text(x + 8, TOP + 6, String(i + 1), { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '14px', color: '#ffffff', backgroundColor: '#00000088', padding: { x: 4, y: 1 } }).setDepth(DEPTH + 1);
      bg.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(defId, p));
      blocker.set(`toolbar/${defId}`, bounds);
      this.cards.push({ defId, bounds, bg, objects: [icon, name, cost, hint], affordable: true });
      this.costs.set(defId, cost);
    });
    scene.input.on('pointermove', this.onMove);
    scene.input.on('pointerup', this.onUp);
    this.offController = controller.onChange((s) => this.refresh(s));
    this.refresh(controller.current);
  }

  private readonly costs = new Map<string, Phaser.GameObjects.Text>();
  /** Borde derecho de la última tarjeta (la barra de poderes empieza después). */
  readonly right: number;

  /** Costes que se muestran en las tarjetas (vienen de `defenses.json`; la economía de la Fase 6 los atenuará si faltan granos). */
  setCosts(costOf: (defId: string) => number): void {
    for (const [defId, text] of this.costs) text.setText(String(costOf(defId)));
  }

  /** Atenúa las tarjetas que no se pueden pagar (la colocación sigue permitida: falla con el motivo `no_funds`). */
  setAffordable(can: (defId: string) => boolean): void {
    for (const c of this.cards) {
      const ok = can(c.defId);
      if (ok === c.affordable) continue;
      c.affordable = ok;
      c.bg.setAlpha(ok ? 1 : 0.55);
      c.objects.forEach((o) => (o as Phaser.GameObjects.Image).setAlpha?.(ok ? 1 : 0.5));
    }
  }

  /** Estado de la tarjeta `n` (para las pruebas). */
  isAffordable(n: number): boolean {
    return this.cards[n - 1]?.affordable ?? true;
  }

  /** Centro de la tarjeta de la ranura `n` (1..), para las pruebas de navegador. */
  slotCenter(n: number): { x: number; y: number } | null {
    const c = this.cards[n - 1];
    return c ? { x: c.bounds.x + c.bounds.width / 2, y: c.bounds.y + c.bounds.height / 2 } : null;
  }

  /** Arrastre en curso desde una tarjeta (con la posición del puntero), o null. */
  get dragging(): DragState | null {
    return this.drag;
  }

  destroy(): void {
    this.offController();
    this.scene.input.off('pointermove', this.onMove);
    this.scene.input.off('pointerup', this.onUp);
    for (const c of this.cards) {
      this.blocker.remove(`toolbar/${c.defId}`);
      c.bg.destroy();
      c.objects.forEach((o) => o.destroy());
    }
    this.cards.length = 0;
    this.costs.clear();
  }

  private onDown(defId: string, p: Phaser.Input.Pointer): void {
    const wasActive = this.controller.current.placing === defId;
    if (!wasActive) this.controller.choose(defId);
    this.pressed = { defId, wasActive, startX: p.x, startY: p.y, dragging: false };
  }

  private readonly onMove = (p: Phaser.Input.Pointer): void => {
    const pr = this.pressed;
    if (!pr) return;
    if (!pr.dragging && Math.hypot(p.x - pr.startX, p.y - pr.startY) >= DRAG_THRESHOLD) pr.dragging = true;
    if (pr.dragging) this.drag = { defId: pr.defId, x: p.x, y: p.y - (p.wasTouch ? TOUCH_DRAG_OFFSET : 0), touch: p.wasTouch };
  };

  private readonly onUp = (p: Phaser.Input.Pointer): void => {
    const pr = this.pressed;
    this.pressed = null;
    if (!pr) return;
    if (pr.dragging) {
      this.drag = null;
      this.callbacks.drop(pr.defId, p.x, p.y - (p.wasTouch ? TOUCH_DRAG_OFFSET : 0));
    } else if (pr.wasActive) {
      this.controller.cancel(); // un clic sobre la tarjeta ya elegida la suelta
    }
  };

  private refresh(s: PlacementState): void {
    for (const c of this.cards) {
      const active = s.placing === c.defId;
      c.bg.setStrokeStyle(active ? 5 : 3, active ? 0xffe14d : 0xf2e6a0, active ? 1 : 0.6);
      c.bg.setFillStyle(active ? 0x3d7a2a : 0x1d3a18, 0.9);
    }
  }
}
