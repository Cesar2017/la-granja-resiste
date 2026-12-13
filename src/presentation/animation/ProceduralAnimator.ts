import type { AnimationController } from './AnimationController';

/** Lo mínimo que necesita el animador de un objeto de Phaser (`Image`, `Sprite`, `Container`...). */
export interface PuppetTarget {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
}

/** Pose base de la vista: la pose animada se SUMA a ella cada frame. */
export interface PuppetBase {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
}

export interface AnimHandle {
  readonly target: PuppetTarget;
  readonly controller: AnimationController;
  /** La vista actualiza `base` (p. ej. al moverse la hormiga); el animador no la toca. */
  readonly base: PuppetBase;
  /** -1 si la vista está volteada (flipX): invierte el desplazamiento horizontal y el giro. */
  mirror: 1 | -1;
  /** Falso mientras la vista está oculta o en el pool: se salta el cálculo. */
  active: boolean;
  /**
   * Se llama cuando cambia el fotograma de un clip de fotogramas (atlas y nombre) o al volver a un clip
   * procedural (ambos null: la vista restaura su fotograma base).
   */
  onFrame: ((atlas: string | null, frame: string | null) => void) | null;
  /** Último fotograma notificado (uso interno). */
  shownFrame: string | null;
}

/**
 * Un único `update` por escena recorre todas las vistas activas (sin tweens por hormiga).
 * Sin asignaciones por frame.
 */
export class ProceduralAnimator {
  private readonly handles: AnimHandle[] = [];

  get count(): number {
    return this.handles.length;
  }

  attach(target: PuppetTarget, controller: AnimationController, base: PuppetBase): AnimHandle {
    const handle: AnimHandle = { target, controller, base, mirror: 1, active: true, onFrame: null, shownFrame: null };
    this.handles.push(handle);
    return handle;
  }

  detach(handle: AnimHandle): void {
    const i = this.handles.indexOf(handle);
    if (i < 0) return;
    const last = this.handles.length - 1;
    const tail = this.handles[last];
    if (tail && i !== last) this.handles[i] = tail;
    this.handles.pop();
  }

  /** `dtReal` en segundos. Aplica `base + pose` a cada objeto activo. */
  update(dtReal: number): void {
    for (const h of this.handles) {
      if (!h.active) continue;
      const pose = h.controller.update(dtReal);
      const frame = h.controller.frameName;
      if (frame !== h.shownFrame) {
        h.shownFrame = frame;
        h.onFrame?.(h.controller.frameAtlas, frame);
      }
      const t = h.target;
      const b = h.base;
      t.x = b.x + pose.dx * h.mirror;
      t.y = b.y + pose.dy;
      t.rotation = pose.rot * h.mirror;
      t.scaleX = b.scaleX * pose.sx;
      t.scaleY = b.scaleY * pose.sy;
      t.alpha = b.alpha * pose.alpha;
    }
  }
}
