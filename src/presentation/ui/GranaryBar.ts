import type Phaser from 'phaser';
import { t } from '../i18n';

const W = 200;
const H = 22;

/** Barra de salud del granero (arriba a la izquierda). Verde, amarilla bajo el 50 % y roja bajo el 25 %. */
export class GranaryBar {
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private shown = -1;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
  ) {
    scene.add.text(x, y - 18, `🏠 ${t('hud.granary')}`, { fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#fff8dc' }).setOrigin(0, 0.5);
    scene.add.rectangle(x, y + 6, W, H, 0x1d1d1d, 0.9).setOrigin(0, 0.5).setStrokeStyle(2, 0xf2e6a0, 0.8);
    this.fill = scene.add.rectangle(x + 2, y + 6, W - 4, H - 4, 0x4caf50).setOrigin(0, 0.5);
    this.label = scene.add.text(x + W / 2, y + 6, '', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
  }

  /** Ancho útil para que otros elementos se coloquen a su derecha. */
  static readonly WIDTH = W;

  update(hp: number, max: number): void {
    if (hp === this.shown) return;
    this.shown = hp;
    const ratio = Math.max(0, Math.min(1, hp / max));
    this.fill.setSize(Math.max(0, (W - 4) * ratio), H - 4);
    this.fill.setFillStyle(ratio > 0.5 ? 0x4caf50 : ratio > 0.25 ? 0xf2c230 : 0xd9412b);
    this.label.setText(`${Math.ceil(hp)} / ${max}`);
  }

  get left(): number {
    return this.x;
  }
  get center(): number {
    return this.y;
  }
}
