import type Phaser from 'phaser';
import type { AnimationController } from '../animation/AnimationController';
import type { AnimationRegistry } from '../animation/AnimationRegistry';
import type { AnimHandle, ProceduralAnimator } from '../animation/ProceduralAnimator';

/** Escala de los sprites en el tablero (SPRITE_ANALYSIS §4: 1.0 UI, 0.6 tablero). */
export const BOARD_SCALE = 0.6;

export interface PuppetDeps {
  readonly scene: Phaser.Scene;
  readonly animator: ProceduralAnimator;
  readonly registry: AnimationRegistry;
}

export interface PuppetOptions {
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly depth?: number;
  /** Desfase (s) para que las vistas periódicas no se muevan al unísono. */
  readonly phase?: number;
}

/**
 * Vista de un personaje animado: una `Image` del atlas + un `AnimationController`.
 * Es pasiva: la animan el `ProceduralAnimator` de la escena y el estado que le diga quien la usa.
 * La posición que se fija aquí es la pose BASE; el animador le suma el balanceo, el giro, etc.
 */
export class PuppetView {
  readonly image: Phaser.GameObjects.Image;
  readonly controller: AnimationController;
  private readonly handle: AnimHandle;
  private readonly baseAtlas: string;
  private readonly baseFrame: string;

  constructor(
    private readonly deps: PuppetDeps,
    readonly entityId: string,
    opts: PuppetOptions = {},
  ) {
    const { scene, animator, registry } = deps;
    const character = registry.character(registry.characterKeyOf(entityId));
    this.baseAtlas = character.atlas;
    this.baseFrame = character.frame;
    this.controller = registry.createController(entityId, opts.phase ?? 0);
    const scale = opts.scale ?? character.boardScale ?? BOARD_SCALE;
    this.image = scene.add.image(opts.x ?? 0, opts.y ?? 0, this.baseAtlas, this.baseFrame).setScale(scale);
    if (opts.depth !== undefined) this.image.setDepth(opts.depth);
    this.handle = animator.attach(this.image, this.controller, {
      x: opts.x ?? 0,
      y: opts.y ?? 0,
      scaleX: scale,
      scaleY: scale,
      alpha: 1,
    });
    this.handle.onFrame = (atlas, frame) => {
      if (atlas !== null && frame !== null) this.image.setTexture(atlas, frame);
      else this.image.setTexture(this.baseAtlas, this.baseFrame);
    };
  }

  /** ¿El personaje tiene este clip? */
  hasClip(clipId: string): boolean {
    return clipId in this.deps.registry.character(this.deps.registry.characterKeyOf(this.entityId)).clips;
  }

  /** ¿El personaje tiene clip propio para este estado lógico? */
  hasState(state: string): boolean {
    return this.controller.hasState(state);
  }

  setPosition(x: number, y: number): this {
    this.handle.base.x = x;
    this.handle.base.y = y;
    return this;
  }

  setBaseScale(scale: number): this {
    this.handle.base.scaleX = scale;
    this.handle.base.scaleY = scale;
    return this;
  }

  /** Opacidad base (la excavadora enterrada se ve tenue). */
  setAlpha(alpha: number): this {
    this.handle.base.alpha = alpha;
    return this;
  }

  setDepth(depth: number): this {
    this.image.setDepth(depth);
    return this;
  }

  /** Estado lógico (`walking`, `attacking`...) → clip de `animations.json`. */
  setState(state: string): this {
    this.controller.setState(state);
    return this;
  }

  /** Reproduce un clip concreto por id (p. ej. `walk_frames`). */
  playClip(clipId: string): this {
    this.controller.play(clipId);
    return this;
  }

  /** Ritmo relativo de la animación (velocidad de movimiento / velocidad de referencia). */
  setRate(rate: number): this {
    this.controller.setRate(rate);
    return this;
  }

  /** Voltea horizontalmente (p. ej. la ladrona huyendo): invierte también el balanceo lateral. */
  setFlipped(flipped: boolean): this {
    this.image.setFlipX(flipped);
    this.handle.mirror = flipped ? -1 : 1;
    return this;
  }

  /** Desvanece la vista en `ms` milisegundos y la destruye (restos de una planta que explotó o cayó). */
  fadeOutAndDestroy(ms: number): void {
    this.deps.scene.tweens.add({ targets: this.handle.base, alpha: 0, duration: ms, onComplete: () => this.destroy() });
  }

  setVisible(visible: boolean): this {
    this.image.setVisible(visible);
    this.handle.active = visible;
    return this;
  }

  destroy(): void {
    this.deps.animator.detach(this.handle);
    this.image.destroy();
  }
}
