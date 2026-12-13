import Phaser from 'phaser';
import { CONTENT } from '../../game/content/loadContent';
import type { ProjectileDef } from '../../game/content/schemas/projectiles';
import type { MatchSession } from '../../game/session';
import type { BoardProjection } from '../projection/BoardProjection';

type ProjectileVisual = NonNullable<ProjectileDef['visual']>;

const FX_DEPTH = 800;
const BAR_W = 44;
const BAR_H = 6;
/** Altura de las barras sobre los pies (px) para hormigas y objetos. */
const ANT_BAR_Y = -4;
const DEFENSE_BAR_Y = -6;
const MAX_FLOATING = 40;

/**
 * Lo que se ve del combate: proyectiles (círculos de color hasta que haya sprite propio), barras de vida de lo
 * dañado, migas en el suelo, cifras de daño y nubes al caer una hormiga o un objeto. Solo lee la simulación.
 */
export class CombatLayer {
  private readonly shots: Phaser.GameObjects.Graphics;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly crumbs = new Map<number, Phaser.GameObjects.Ellipse>();
  private readonly colors = new Map<string, number>();
  /** Proyectiles con sprite propio (`visual` en projectiles.json) y la reserva de imágenes que se reutilizan cada fotograma. */
  private readonly sprites = new Map<string, ProjectileVisual>();
  /** Impactos en curso (se reproducen una vez donde pega el proyectil y se retiran). */
  private readonly impacts: Array<{ img: Phaser.GameObjects.Image; t0: number; frames: readonly string[]; fps: number; atlas: string }> = [];
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly off: Array<() => void> = [];
  private floating = 0;
  /** Presupuesto adaptativo de efectos (Fase 12): reduce los textos y bocanadas simultáneos si el juego va justo. */
  fxBudget: { limit(base: number): number } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly session: MatchSession,
    private readonly projection: BoardProjection,
  ) {
    this.shots = scene.add.graphics().setDepth(FX_DEPTH);
    this.bars = scene.add.graphics().setDepth(FX_DEPTH - 1);
    for (const p of session.ctx.content.get(CONTENT.projectiles)) {
      this.colors.set(p.id, Phaser.Display.Color.HexStringToColor(p.color).color);
      if (p.visual) this.sprites.set(p.id, p.visual);
    }
    const ev = session.events;
    this.off.push(
      ev.on('projectile/hit', (e) => this.impact(e.defId, e.lane, e.x)),
      ev.on('crumb/dropped', (e) => this.addCrumb(e.id, e.lane, e.x)),
      ev.on('crumb/expired', (e) => this.removeCrumb(e.id)),
      ev.on('crumb/collected', (e) => {
        const c = this.crumbs.get(e.id);
        if (c) this.floatText(c.x, c.y - 20, `+${e.value}`, '#ffe14d');
        this.removeCrumb(e.id);
      }),
      ev.on('damage/dealt', (e) => {
        if (e.blocked) return;
        const at = this.positionOf(e.target);
        if (at && e.amount >= 1) this.floatText(at.x, at.y - 40, String(Math.round(e.amount)), '#ffe9a8');
      }),
      ev.on('ant/died', (e) => this.puff(this.projection.worldToScreen({ lane: e.lane, x: e.x }), 0xf2e6c9)),
      ev.on('defense/destroyed', (e) => this.puff(this.projection.cellToScreen(e.cell), 0xc9b27a)),
    );
  }

  get crumbCount(): number {
    return this.crumbs.size;
  }

  /** Miga bajo el punto (x, y) de pantalla, o null (para recogerla con el clic, el toque o el paso del puntero). */
  crumbAt(x: number, y: number, radius = 34): number | null {
    let best: number | null = null;
    let bestD = radius;
    for (const [id, c] of this.crumbs) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d <= bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  }

  /** Posición en pantalla de la primera miga (solo para las pruebas de navegador). */
  firstCrumbPosition(): { x: number; y: number } | null {
    for (const c of this.crumbs.values()) return { x: c.x, y: c.y };
    return null;
  }

  /** `alpha` ∈ [0,1): interpolación entre el tick anterior y el actual. */
  render(alpha: number): void {
    this.drawProjectiles(alpha);
    this.drawBars();
  }

  destroy(): void {
    for (const off of this.off) off();
    this.off.length = 0;
    this.shots.destroy();
    for (const img of this.pool) img.destroy();
    this.pool.length = 0;
    for (const im of this.impacts) im.img.destroy();
    this.impacts.length = 0;
    this.bars.destroy();
    for (const c of this.crumbs.values()) c.destroy();
    this.crumbs.clear();
  }

  private drawProjectiles(alpha: number): void {
    const g = this.shots;
    g.clear();
    const cellH = this.projection.cellRect({ row: 0, col: 0 }).height;
    let used = 0;
    for (const p of this.session.ctx.projectiles.active) {
      const x = p.prevX + (p.x - p.prevX) * alpha;
      const lane = p.prevLane + (p.lane - p.prevLane) * alpha;
      const s = this.projection.worldToScreen({ lane, x });
      const u = Math.min(1, p.u);
      const lift = p.trajectory === 'parabolic' ? p.arcHeight * 4 * u * (1 - u) * cellH : 0;
      const sprite = this.sprites.get(p.defId);
      if (sprite) {
        let img = this.pool[used];
        if (!img) {
          img = this.scene.add.image(0, 0, sprite.atlas, sprite.frame).setDepth(FX_DEPTH);
          this.pool.push(img);
        }
        used++;
        if (lift > 0) g.fillStyle(0x000000, 0.25).fillEllipse(s.x, s.y + 20, 14, 6);
        const names = sprite.frames;
        const frame = names ? (names[Math.floor((this.scene.time.now / 1000) * sprite.fps) % names.length] ?? sprite.frame) : sprite.frame;
        img.setTexture(sprite.atlas, frame).setScale(sprite.scale).setPosition(s.x, s.y + 14 - lift - 20 - (sprite.rise > 0 ? sprite.rise * Math.min(1, (p.age * p.speed) / sprite.riseCells) : 0)).setVisible(true);
        if (sprite.rotate) {
          const prev = this.projection.worldToScreen({ lane: p.prevLane, x: p.prevX });
          const now = this.projection.worldToScreen({ lane: p.lane, x: p.x });
          const moved = Math.hypot(now.x - prev.x, now.y - prev.y) > 0.01;
          img.setRotation(moved ? Math.atan2(now.y - prev.y, now.x - prev.x) - (sprite.artAngle * Math.PI) / 180 : 0);
        } else if (img.rotation !== 0) {
          img.setRotation(0);
        }
        continue;
      }
      const color = this.colors.get(p.defId) ?? 0xffffff;
      if (lift > 0) g.fillStyle(0x000000, 0.25).fillEllipse(s.x, s.y + 20, 14, 6); // sombra en el suelo
      g.fillStyle(color, 1).fillCircle(s.x, s.y + 14 - lift - 20, p.trajectory === 'parabolic' ? 9 : 5);
      g.lineStyle(1, 0x000000, 0.5).strokeCircle(s.x, s.y + 14 - lift - 20, p.trajectory === 'parabolic' ? 9 : 5);
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i]?.setVisible(false);
    this.updateImpacts();
  }

  private impact(defId: string, lane: number, x: number): void {
    const v = this.sprites.get(defId);
    if (!v?.impact) return;
    const s = this.projection.worldToScreen({ lane, x });
    const img = this.scene.add.image(s.x, s.y - 6, v.atlas, v.impact[0]).setScale(v.scale * 1.15).setDepth(FX_DEPTH);
    this.impacts.push({ img, t0: this.scene.time.now, frames: v.impact, fps: v.fps, atlas: v.atlas });
  }

  private updateImpacts(): void {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const im = this.impacts[i];
      if (!im) continue;
      const k = Math.floor(((this.scene.time.now - im.t0) / 1000) * im.fps);
      const name = im.frames[k];
      if (name === undefined) {
        im.img.destroy();
        this.impacts.splice(i, 1);
      } else {
        im.img.setTexture(im.atlas, name);
      }
    }
  }

  /** Barras de vida solo para lo que ya recibió daño (sin ruido en pantalla). */
  private drawBars(): void {
    const g = this.bars;
    g.clear();
    const { world } = this.session.ctx;
    for (const id of world.query('health', 'kind')) {
      const h = world.get(id, 'health');
      const kind = world.get(id, 'kind');
      if (!h || !kind || h.hp >= h.max || h.hp <= 0 || world.isPendingDestroy(id)) continue;
      let at: { x: number; y: number } | null = null;
      if (kind.kind === 'ant') {
        const mover = world.get(id, 'mover');
        const pos = world.get(id, 'lanePos');
        if (pos) at = this.projection.worldToScreen({ lane: mover?.laneVisual ?? pos.lane, x: pos.x });
        if (at) at = { x: at.x, y: at.y + ANT_BAR_Y + 26 };
      } else if (kind.kind === 'defense') {
        const cell = world.get(id, 'cell');
        if (cell) at = this.projection.cellToScreen(cell);
        if (at) at = { x: at.x, y: at.y + DEFENSE_BAR_Y + 30 };
      }
      if (!at) continue;
      const ratio = h.hp / h.max;
      const color = ratio > 0.6 ? 0x6cc24a : ratio > 0.3 ? 0xf2c230 : 0xd9473b;
      g.fillStyle(0x000000, 0.55).fillRect(at.x - BAR_W / 2 - 1, at.y - 1, BAR_W + 2, BAR_H + 2);
      g.fillStyle(color, 1).fillRect(at.x - BAR_W / 2, at.y, BAR_W * ratio, BAR_H);
    }
  }

  private positionOf(id: number): { x: number; y: number } | null {
    const { world } = this.session.ctx;
    const cell = world.get(id as never, 'cell');
    if (cell) return this.projection.cellToScreen(cell);
    const pos = world.get(id as never, 'lanePos');
    return pos ? this.projection.worldToScreen({ lane: pos.lane, x: pos.x }) : null;
  }

  private addCrumb(id: number, lane: number, x: number): void {
    const p = this.projection.worldToScreen({ lane, x });
    const crumb = this.scene.add.ellipse(p.x, p.y + 36, 14, 10, 0xe2b04a).setStrokeStyle(2, 0x6b4a1b).setDepth(this.projection.depthOf(lane) - 1);
    crumb.setScale(0.2);
    this.scene.tweens.add({ targets: crumb, scale: 1, duration: 160, ease: 'Back.Out' });
    this.crumbs.set(id, crumb);
  }

  private removeCrumb(id: number): void {
    const crumb = this.crumbs.get(id);
    if (!crumb) return;
    this.crumbs.delete(id);
    this.scene.tweens.add({ targets: crumb, alpha: 0, duration: 200, onComplete: () => crumb.destroy() });
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    if (this.floating >= (this.fxBudget?.limit(MAX_FLOATING) ?? MAX_FLOATING)) return;
    this.floating += 1;
    const t = this.scene.add
      .text(x, y, text, { fontFamily: 'sans-serif', fontSize: '18px', fontStyle: 'bold', color, stroke: '#2a1a05', strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(FX_DEPTH);
    this.scene.tweens.add({
      targets: t,
      y: y - 28,
      alpha: 0,
      duration: 650,
      onComplete: () => {
        t.destroy();
        this.floating -= 1;
      },
    });
  }

  private puff(at: { x: number; y: number }, color: number): void {
    if (this.floating >= (this.fxBudget?.limit(MAX_FLOATING) ?? MAX_FLOATING)) return;
    this.floating += 1;
    const c = this.scene.add.circle(at.x, at.y + 10, 14, color, 0.8).setDepth(FX_DEPTH - 2);
    this.scene.tweens.add({
      targets: c,
      scale: 2.4,
      alpha: 0,
      duration: 380,
      onComplete: () => {
        c.destroy();
        this.floating -= 1;
      },
    });
  }
}
