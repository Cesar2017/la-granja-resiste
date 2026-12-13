import { PuppetView, type PuppetDeps, type PuppetOptions } from './PuppetView';

/**
 * Aspecto de la caminata. `frames` (por defecto): ciclos de fotogramas de `ants_walk` (el estado `walking` ya apunta a
 * `walk_frames` en `animations.json`; `puente` no tiene ciclo y usa el sprite oficial con `bob_tilt`). `fiero`: ciclos de
 * `ants_walk_fiero` (versión de mirada más agresiva). `procedural`: sprite oficial + `bob_tilt` (comparación y depuración).
 */
export type WalkStyle = 'frames' | 'fiero' | 'procedural';

/** Hormiga en el tablero. Las hormigas del arte oficial miran a la izquierda (hacia el granero): no necesitan flip al avanzar. */
export class AntView extends PuppetView {
  constructor(deps: PuppetDeps, antId: string, opts: PuppetOptions = {}) {
    super(deps, antId, opts);
    this.setState('walking');
  }

  /** Fija el aspecto de la caminata (si la hormiga no tiene ese clip, se queda con el de su estado). */
  setWalkStyle(style: WalkStyle): this {
    if (style === 'fiero' && this.hasClip('walk_fiero')) this.playClip('walk_fiero');
    else if (style === 'procedural' && this.hasClip('walk') && !this.hasClip('fly')) this.playClip('walk');
    return this;
  }

  /** `speedMul` relativo a la velocidad normal de la hormiga (1 = normal, 0 = parada). */
  setSpeedMul(speedMul: number): this {
    return this.setRate(speedMul);
  }
}
