import type Phaser from 'phaser';
import type { AbilityState as RuntimeState } from '../../engine/abilities';
import type { AbilityController, AbilityState } from '../../game/input/AbilityController';
import { t, type TextKey } from '../i18n';
import type { Rect } from '../projection/BoardProjection';
import type { UiBlocker } from './UiBlocker';

const DEPTH = 900;
const SIZE = 64;
const GAP = 10;
const LEFT = 560;
const TOP = 80;
const KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y'];
const ICON_ATLAS = 'granja_base';

interface Slot {
  readonly id: string;
  readonly bounds: Rect;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly shade: Phaser.GameObjects.Rectangle;
  readonly label: Phaser.GameObjects.Text;
  readonly objects: Phaser.GameObjects.GameObject[];
}

/**
 * Barra de poderes: un icono por poder con la recarga como cortina que baja, los segundos que faltan, la tecla
 * (Q W E R T Y) y un marco amarillo mientras dura el efecto. Clic o toque lo lanza (o empieza a elegir objetivo).
 * Pasiva: la escena le pasa el estado de la simulación cada fotograma.
 */
export class AbilityBar {
  private readonly slots: Slot[] = [];
  private readonly prompt: Phaser.GameObjects.Text;
  private readonly flashText: Phaser.GameObjects.Text;
  private readonly textX: number;
  private readonly textY: number;
  private flashUntil = 0;
  private lastSerial = 0;
  private readonly off: () => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly controller: AbilityController,
    iconOf: (abilityId: string) => string,
    private readonly blocker: UiBlocker,
    /** Borde izquierdo de la barra (después de las tarjetas de objetos). */
    left: number = LEFT,
  ) {
    controller.slots.forEach((id, i) => {
      const x = left + i * (SIZE + GAP);
      const cx = x + SIZE / 2;
      const cy = TOP + SIZE / 2;
      const bounds: Rect = { x, y: TOP, width: SIZE, height: SIZE };
      const bg = scene.add.rectangle(cx, cy, SIZE, SIZE, 0x1d3a18, 0.9).setStrokeStyle(3, 0xf2e6a0, 0.7).setDepth(DEPTH).setInteractive({ useHandCursor: true });
      const icon = scene.add.image(cx, cy, ICON_ATLAS, iconOf(id)).setDepth(DEPTH + 1);
      icon.setScale(Math.min((SIZE - 12) / icon.width, (SIZE - 12) / icon.height));
      const shade = scene.add.rectangle(cx, TOP, SIZE - 4, 0, 0x000000, 0.62).setOrigin(0.5, 0).setDepth(DEPTH + 2);
      const label = scene.add.text(cx, cy, '', { fontFamily: 'system-ui, sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5).setDepth(DEPTH + 3);
      const key = scene.add.text(x + 4, TOP + 3, KEYS[i] ?? '', { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '13px', color: '#ffffff', backgroundColor: '#00000099', padding: { x: 3, y: 1 } }).setDepth(DEPTH + 3);
      bg.on('pointerdown', () => controller.choose(id));
      blocker.set(`ability/${id}`, bounds);
      this.slots.push({ id, bounds, bg, shade, label, objects: [icon, key] });
    });
    const style = { fontFamily: 'system-ui, sans-serif', fontSize: '17px', color: '#ffffff', backgroundColor: '#1d3a18dd', padding: { x: 8, y: 4 } } as const;
    // Con la barra a la derecha del todo, los avisos salen centrados bajo el tablero para que no tapen las tarjetas.
    const right = left > 640;
    this.textX = right ? 640 : left;
    this.textY = right ? 560 : TOP + SIZE + 8;
    this.prompt = scene.add.text(this.textX, this.textY, '', style).setOrigin(right ? 0.5 : 0, 0).setDepth(DEPTH).setVisible(false);
    this.flashText = scene.add.text(this.textX, this.textY, '', { ...style, backgroundColor: '#8a1c1cdd' }).setOrigin(right ? 0.5 : 0, 0).setDepth(DEPTH + 1).setVisible(false);
    this.off = controller.onChange((s) => this.onState(s));
    this.onState(controller.current);
  }

  /** Centro del hueco `n` (1..), para las pruebas de navegador. */
  slotCenter(n: number): { x: number; y: number } | null {
    const s = this.slots[n - 1];
    return s ? { x: s.bounds.x + s.bounds.width / 2, y: s.bounds.y + s.bounds.height / 2 } : null;
  }

  /** Cortina de recarga, segundos y marco de efecto activo. `now` en ms (para el aviso temporal). */
  update(runtime: readonly RuntimeState[], now: number): void {
    for (const slot of this.slots) {
      const st = runtime.find((r) => r.id === slot.id);
      if (!st) continue;
      const ratio = st.cooldown > 0 ? Math.min(1, st.remaining / st.cooldown) : 0;
      slot.shade.setSize(SIZE - 4, (SIZE - 4) * ratio);
      slot.shade.setPosition(slot.bounds.x + SIZE / 2, slot.bounds.y + 2);
      slot.label.setText(st.remaining > 0 ? String(Math.ceil(st.remaining)) : '');
      const selecting = this.controller.current.selecting?.abilityId === slot.id;
      const lit = selecting || st.active > 0;
      slot.bg.setStrokeStyle(lit ? 5 : 3, lit ? 0xffe14d : 0xf2e6a0, lit ? 1 : st.remaining > 0 ? 0.35 : 0.9);
    }
    if (this.flashText.visible && now > this.flashUntil) this.flashText.setVisible(false);
  }

  destroy(): void {
    this.off();
    for (const s of this.slots) {
      this.blocker.remove(`ability/${s.id}`);
      s.bg.destroy();
      s.shade.destroy();
      s.label.destroy();
      s.objects.forEach((o) => o.destroy());
    }
    this.slots.length = 0;
    this.prompt.destroy();
    this.flashText.destroy();
  }

  private onState(s: AbilityState): void {
    if (s.selecting) this.prompt.setText(`${t(`ability.${s.selecting.abilityId}.name` as TextKey)}: ${t(`ability.stage.${s.selecting.stage}` as TextKey)}`).setVisible(true);
    else this.prompt.setVisible(false);
    if (s.rejection && s.rejection.serial !== this.lastSerial) {
      this.lastSerial = s.rejection.serial;
      this.flashText.setText(t(`ability.reason.${s.rejection.reason}` as TextKey)).setY(this.textY + (s.selecting ? 32 : 0)).setVisible(true);
      this.flashUntil = this.scene.time.now + 1600;
    }
  }
}
