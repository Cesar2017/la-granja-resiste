import { GameError } from '../core/errors';

/** Un manejador puede pedir un cambio de estado devolviendo el id del siguiente. */
export type StateRequest = string | void;

export interface StateHandler<Ctx> {
  enter?(ctx: Ctx): void;
  /** `dt` fijo de simulación (s). Puede devolver el estado al que quiere pasar. */
  update?(ctx: Ctx, dt: number): StateRequest;
  exit?(ctx: Ctx): void;
}

export interface StateDef<Ctx> extends StateHandler<Ctx> {
  /** Prioridad de transición: una petición externa solo gana si su prioridad ≥ la del estado actual (Dying > Stunned > …). */
  readonly priority?: number;
}

/**
 * Máquina de estados mínima y determinista (SYSTEMS_SPECIFICATION §6). Una instancia por entidad.
 * - `update` llama al manejador actual; lo que devuelve es una salida VOLUNTARIA (siempre se acepta).
 * - `request` es una petición EXTERNA (aturdimiento, muerte…): se acepta si su prioridad ≥ la del estado actual.
 * Sin RNG, sin tiempo real y sin asignaciones por tick.
 */
export class StateMachine<Ctx> {
  private current: string;
  private elapsedInState = 0;
  private readonly changeListeners: Array<(from: string, to: string) => void> = [];

  constructor(
    private readonly states: Readonly<Record<string, StateDef<Ctx>>>,
    initial: string,
    private readonly ctx: Ctx,
  ) {
    if (!(initial in states)) throw new GameError('fsm/unknown_state', `Estado inicial desconocido: ${initial}`, { initial });
    this.current = initial;
    states[initial]?.enter?.(ctx);
  }

  get state(): string {
    return this.current;
  }

  /** Segundos de simulación en el estado actual. */
  get timeInState(): number {
    return this.elapsedInState;
  }

  onChange(fn: (from: string, to: string) => void): void {
    this.changeListeners.push(fn);
  }

  priorityOf(state: string): number {
    return this.states[state]?.priority ?? 0;
  }

  /** Petición externa. Devuelve true si el cambio se aplicó. Pedir el estado actual no hace nada. */
  request(to: string): boolean {
    if (!(to in this.states)) throw new GameError('fsm/unknown_state', `Estado desconocido: ${to}`, { to });
    if (to === this.current || this.priorityOf(to) < this.priorityOf(this.current)) return false;
    this.change(to);
    return true;
  }

  update(dt: number): void {
    this.elapsedInState += dt;
    const next = this.states[this.current]?.update?.(this.ctx, dt);
    if (typeof next === 'string' && next !== this.current) {
      if (!(next in this.states)) throw new GameError('fsm/unknown_state', `Estado desconocido: ${next}`, { next });
      this.change(next);
    }
  }

  private change(to: string): void {
    const from = this.current;
    this.states[from]?.exit?.(this.ctx);
    this.current = to;
    this.elapsedInState = 0;
    this.states[to]?.enter?.(this.ctx);
    for (const fn of this.changeListeners) fn(from, to);
  }
}
