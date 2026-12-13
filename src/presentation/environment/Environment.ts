import Phaser from 'phaser';
import type { ScenarioDef } from '../../game/content/schemas/scenarios';
import type { BoardProjection } from '../projection/BoardProjection';
import { approach, flicker, hexToInt, rainDrop } from './look';

const DEPTH = 900;
const DROPS = 110;
const RAIN_FADE = 1.2;
/** Oscurecimiento extra del cielo cuando llueve (poder o escenario), sobre el tinte del escenario. */
const RAIN_DARKEN = 0.14;
const GLOW_SIZE = 128;

/**
 * Ambiente del escenario (SYSTEMS_SPECIFICATION §19): tinte global día/noche, faroles aditivos con parpadeo y lluvia
 * (gotas dibujadas, sin texturas). Es solo vista: la lluvia aparece mientras la simulación tenga la marca `wet`
 * (lluvia del escenario o poder) y no modifica nada de la partida.
 */
export class Environment {
  private readonly tint: Phaser.GameObjects.Rectangle;
  private readonly rain: Phaser.GameObjects.Graphics;
  private readonly lights: Phaser.GameObjects.Image[] = [];
  private bulbs: Phaser.GameObjects.Graphics | null = null;
  private readonly glowKey: string;
  private rainLevel: number;
  private time = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly scenario: ScenarioDef,
    projection: BoardProjection,
    private readonly isWet: () => boolean,
  ) {
    this.glowKey = `env_glow_${scenario.id}`;
    const { lighting } = scenario;
    this.tint = scene.add.rectangle(640, 360, 3400, 2200, hexToInt(lighting.ambientTint), lighting.ambientAlpha).setDepth(DEPTH);
    this.rain = scene.add.graphics().setDepth(DEPTH + 2);
    this.rainLevel = isWet() ? 1 : 0;

    if (lighting.lights.length > 0) {
      this.makeGlowTexture();
      const bulbs = scene.add.graphics().setDepth(DEPTH + 1);
      this.bulbs = bulbs;
      const cell = projection.boardRect.width / projection.cols;
      for (const l of lighting.lights) {
        const p = projection.worldToScreen({ lane: l.row, x: l.col });
        const color = hexToInt(l.color);
        const glow = scene.add.image(p.x, p.y - 30, this.glowKey).setBlendMode(Phaser.BlendModes.ADD).setTint(color).setDisplaySize(l.radius * cell * 2, l.radius * cell * 2).setDepth(DEPTH + 1);
        this.lights.push(glow);
        bulbs.fillStyle(0x2a1d12, 1).fillRect(p.x - 3, p.y - 30, 6, 52);
        bulbs.fillStyle(color, 1).fillCircle(p.x, p.y - 34, 8);
      }
    }
  }

  /** ¿Se ve la lluvia? (la simulación tiene la marca `wet`). */
  get raining(): boolean {
    return this.rainLevel > 0.5;
  }

  get lightCount(): number {
    return this.lights.length;
  }

  update(dt: number): void {
    this.time += dt;
    this.rainLevel = approach(this.rainLevel, this.isWet() ? 1 : 0, 1 / RAIN_FADE, dt);
    this.lights.forEach((l, i) => l.setAlpha(0.55 * flicker(i, this.time)));
    this.tint.setAlpha(this.scenario.lighting.ambientAlpha + RAIN_DARKEN * this.rainLevel);
    this.drawRain();
  }

  destroy(): void {
    this.tint.destroy();
    this.rain.destroy();
    this.bulbs?.destroy();
    this.lights.forEach((l) => l.destroy());
    this.lights.length = 0;
    if (this.scene.textures.exists(this.glowKey)) this.scene.textures.remove(this.glowKey);
  }

  private drawRain(): void {
    const g = this.rain;
    g.clear();
    if (this.rainLevel <= 0.01) return;
    g.lineStyle(2, 0xd8e8ff, 0.5 * this.rainLevel);
    const count = Math.ceil(DROPS * this.rainLevel);
    for (let i = 0; i < count; i++) {
      const d = rainDrop(i, this.time, 1280, 720);
      g.lineBetween(d.x, d.y, d.x + d.dx, d.y + d.dy);
    }
  }

  /** Disco de luz blanco que se desvanece hacia el borde (se tiñe con el color de cada farol). */
  private makeGlowTexture(): void {
    if (this.scene.textures.exists(this.glowKey)) return;
    const tex = this.scene.textures.createCanvas(this.glowKey, GLOW_SIZE, GLOW_SIZE);
    if (!tex) return;
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(GLOW_SIZE / 2, GLOW_SIZE / 2, 0, GLOW_SIZE / 2, GLOW_SIZE / 2, GLOW_SIZE / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
    tex.refresh();
  }
}
