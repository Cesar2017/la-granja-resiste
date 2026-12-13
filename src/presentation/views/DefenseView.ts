import { PuppetView, type PuppetDeps, type PuppetOptions } from './PuppetView';

/**
 * Objeto de granja colocado en una casilla. Reposa en `idle`, o en el estado de desgaste que toque según su vida
 * (`wear` del personaje: p. ej. la calabaza va royéndose fotograma a fotograma). Las acciones (disparar, pinchar,
 * explotar) lo sacan del reposo un rato y `rest()` lo devuelve; si el personaje tiene la versión gastada de la acción
 * (`<estado>@<desgaste>`), se usa la que corresponde a su vida.
 */
export class DefenseView extends PuppetView {
  private wearState: string | null = null;
  private resting = true;
  private readonly wear: ReadonlyArray<{ readonly below: number; readonly state: string }>;

  constructor(deps: PuppetDeps, defenseId: string, opts: PuppetOptions = {}) {
    super(deps, defenseId, opts);
    this.wear = deps.registry.character(deps.registry.characterKeyOf(defenseId)).wear;
    this.setState('idle');
  }

  /** Estado de reposo según la fracción de vida (1 = intacto). Sin `wear` en los datos no hace nada. */
  setHealthFraction(fraction: number): void {
    let state: string | null = null;
    for (const w of this.wear) if (fraction < w.below) state = w.state;
    if (state === this.wearState) return;
    this.wearState = state;
    if (this.resting) this.rest();
  }

  /** Pone un estado de acción (si el personaje lo tiene) y deja de estar en reposo. Devuelve false si no lo tiene. */
  act(state: string): boolean {
    if (!this.hasState(state)) return false;
    this.resting = false;
    // Con desgaste, la acción puede tener su versión gastada: `<estado>@<desgaste>` (p. ej. `producing@wear1`).
    const worn = this.wearState === null ? null : `${state}@${this.wearState}`;
    this.setState(worn !== null && this.hasState(worn) ? worn : state);
    return true;
  }

  /** Vuelve al reposo (el estado de desgaste actual o `idle`). */
  rest(): void {
    this.resting = true;
    this.setState(this.wearState ?? 'idle');
  }
}
