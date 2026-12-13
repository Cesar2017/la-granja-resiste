import type Phaser from 'phaser';
import type { MatchSession } from '../../game/session';
import type { BoardProjection } from '../projection/BoardProjection';
import { frameNamesOf } from '../../game/content/schemas/animations';
import { DefenseView } from './DefenseView';
import type { PuppetDeps } from './PuppetView';

/** Distancia de la base del objeto al centro de la casilla. */
export const DEFENSE_FEET_OFFSET = 30;
/** Lo que dura el gesto de producir o disparar (clip `produce`/`shoot`) antes de volver al reposo. */
const ACT_SECONDS = 0.65;
/** Cada cuánto se revisa la vida para cambiar el fotograma de desgaste. */
const WEAR_POLL = 0.2;
/** Tiempo que se ven los restos (fotograma final) antes de desvanecerse. */
const EXPLOSION_MS = 800;
const REMAINS_HOLD_MS = 900;
const REMAINS_FADE_MS = 700;

/**
 * Una `DefenseView` por cada defensa de la simulación: las crea y destruye con `defense/placed` y `defense/removed`.
 * Solo lee la simulación. Los objetos van detrás de las hormigas de su carril. Además:
 *  - gestos: producir, disparar (`projectile/spawned` con origen) y `defense/acted` (morder, pinchar, mecha, explosión);
 *  - desgaste: el fotograma cambia según la vida (`wear` en `animations.json`);
 *  - restos: lo que explota o cae deja su último fotograma un momento y se desvanece.
 */
export class DefenseLayer {
  private readonly views = new Map<number, DefenseView>();
  /** Defensas que dejan restos al retirarse: id → espera (ms) antes de enseñarlos (la explosión se ve primero). */
  private readonly spent = new Map<number, number>();
  private readonly gestures = new Map<number, number>();
  private readonly off: Array<() => void> = [];
  /** Efectos de explosión en curso (clip `explosion_fx` del objeto, a la escala de su radio). */
  private readonly blasts: Array<{ img: Phaser.GameObjects.Image; atlas: string; frames: readonly string[]; fps: number; t: number }> = [];
  private pollIn = 0;

  constructor(
    private readonly deps: PuppetDeps,
    private readonly session: MatchSession,
    private readonly projection: BoardProjection,
  ) {
    for (const d of session.defenseSnapshot()) this.add(d.id, d.defId, { row: d.row, col: d.col });
    this.off.push(
      session.events.on('defense/placed', (e) => this.add(e.id, e.defId, e.cell)),
      session.events.on('defense/removed', (e) => this.remove(e.id)),
      session.events.on('defense/destroyed', (e) => this.spent.set(e.id, 0)),
      // Producir o disparar: el cultivo hace su salto con la semilla saliendo y vuelve al reposo.
      session.events.on('defense/produced', (e) => this.act(e.id, 'producing', ACT_SECONDS)),
      session.events.on('projectile/spawned', (e) => {
        if (e.source === undefined) return;
        // Un disparo propio (p. ej. la púa al aire del cactus) puede tener su gesto: `producing:<proyectil>`.
        const own = `producing:${e.defId}`;
        this.act(e.source, this.views.get(e.source)?.hasState(own) ? own : 'producing', ACT_SECONDS);
      }),
      session.events.on('defense/acted', (e) => {
        if (e.action === 'explode') {
          this.spent.set(e.id, EXPLOSION_MS);
          this.explosion(e.id, e.radius ?? 1);
        }
        this.act(e.id, e.action, e.seconds, e.then);
      }),
    );
  }

  /** Posición en pantalla de la base de una defensa (de dónde sale la semilla), o null. */
  positionOf(id: number): { x: number; y: number } | null {
    const v = this.views.get(id);
    return v ? { x: v.image.x, y: v.image.y - 40 } : null;
  }

  /** Revisa la vida de las defensas con desgaste (unas 5 veces por segundo). */
  update(dt: number): void {
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i];
      if (!b) continue;
      b.t += dt;
      const name = b.frames[Math.floor(b.t * b.fps)];
      if (name === undefined) {
        b.img.destroy();
        this.blasts.splice(i, 1);
      } else {
        b.img.setTexture(b.atlas, name);
      }
    }
    this.pollIn -= dt;
    if (this.pollIn > 0) return;
    this.pollIn = WEAR_POLL;
    for (const d of this.session.defenseSnapshot()) {
      if (d.maxHp > 0) this.views.get(d.id)?.setHealthFraction(d.hp / d.maxHp);
    }
  }

  /**
   * Pone el estado `state` durante `seconds` (0 = hasta nuevo aviso) y luego `then` o el reposo. Un estado que el
   * personaje no tiene se ignora (el gato también emite `defense/acted` y no tiene clip de morder).
   */
  private act(id: number, state: string, seconds: number, then?: { action: string; seconds: number }): void {
    const view = this.views.get(id);
    if (!view || !view.act(state)) return;
    const token = (this.gestures.get(id) ?? 0) + 1;
    this.gestures.set(id, token);
    if (seconds <= 0) return;
    this.deps.scene.time.delayedCall(seconds * 1000, () => {
      if (this.views.get(id) !== view || this.gestures.get(id) !== token) return;
      if (then && view.act(then.action)) {
        this.deps.scene.time.delayedCall(then.seconds * 1000, () => {
          if (this.views.get(id) === view && this.gestures.get(id) === token) view.rest();
        });
        return;
      }
      view.rest();
    });
  }

  /** Dibuja la explosión del objeto: su clip `explosion_fx` ajustado a `radius` casillas de radio, centrada en su casilla. */
  private explosion(id: number, radius: number): void {
    const view = this.views.get(id);
    if (!view) return;
    const character = this.deps.registry.character(this.deps.registry.characterKeyOf(view.entityId));
    const clip = character.clips['explosion_fx'];
    if (!clip || clip.type !== 'frames') return;
    const frames = frameNamesOf(clip);
    const atlas = clip.atlas ?? character.atlas;
    const first = frames[0];
    if (first === undefined) return;
    // El fotograma virtual de la hoja de efectos mide ≈ 1,15 veces su dibujo más grande: el radio del juego pide el diámetro entero.
    const cell = this.deps.scene.textures.getFrame(atlas, frames[Math.min(5, frames.length - 1)] ?? first);
    const diameter = Math.max(1, radius) * 2 * this.projection.cellRect({ row: 0, col: 0 }).width * 0.9;
    const img = this.deps.scene.add.image(view.image.x, view.image.y - 34, atlas, first).setScale(diameter / (cell.realWidth * 0.87)).setDepth(this.projection.depthOf(0) + 400);
    this.blasts.push({ img, atlas, frames, fps: clip.fps, t: 0 });
  }

  get count(): number {
    return this.views.size;
  }

  destroy(): void {
    for (const off of this.off) off();
    this.off.length = 0;
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    for (const b of this.blasts) b.img.destroy();
    this.blasts.length = 0;
  }

  private add(id: number, defId: string, cell: { row: number; col: number }): void {
    if (this.views.has(id)) return;
    const p = this.projection.cellToScreen(cell);
    const view = new DefenseView(this.deps, defId, { phase: (id * 0.11) % 1 });
    view.setPosition(p.x, p.y + DEFENSE_FEET_OFFSET);
    view.setDepth(this.projection.depthOf(cell.row) - 5);
    this.views.set(id, view);
  }

  private remove(id: number): void {
    const view = this.views.get(id);
    if (!view) return;
    this.views.delete(id);
    this.gestures.delete(id);
    const wait = this.spent.get(id);
    this.spent.delete(id);
    if (wait === undefined || !view.hasState('remains')) {
      view.destroy();
      return;
    }
    // Restos: tras la explosión (si la hubo) se queda el último fotograma un instante y se desvanece.
    const showRemains = (): void => {
      view.act('remains');
      this.deps.scene.time.delayedCall(REMAINS_HOLD_MS, () => view.fadeOutAndDestroy(REMAINS_FADE_MS));
    };
    if (wait === 0) showRemains();
    else this.deps.scene.time.delayedCall(wait, showRemains);
  }
}
