import type { Targeting } from '../../engine/abilities';
import type { CellCoord } from '../../engine/grid/Grid';
import type { AbilityTarget } from '../abilities/effects';
import type { GameCommand } from '../session/commands';

/** Contexto de entrada mientras se elige el objetivo de un poder (definido en `input-contexts.json`). */
export const ABILITY_CONTEXT = 'AbilitySelection';

/** Qué se le pide al jugador ahora: un carril (perro), el objeto a mover o su casilla de destino (mano de la abuela). */
export type SelectionStage = 'lane' | 'from' | 'to';

export type AbilityRejection = 'unknown' | 'cooldown' | 'invalid_target';

export interface AbilityState {
  /** Poder cuyo objetivo se está eligiendo, o null. */
  readonly selecting: { readonly abilityId: string; readonly stage: SelectionStage; readonly from: CellCoord | null } | null;
  /** Último intento fallido (la vista lo muestra un momento). `serial` distingue intentos iguales seguidos. */
  readonly rejection: { readonly abilityId: string; readonly reason: AbilityRejection; readonly serial: number } | null;
}

export interface AbilityDeps {
  readonly stack: { push(id: string): void; pop(id: string): boolean };
  /** Poderes de la barra, en orden (la tecla Q elige el primero). */
  readonly slots: readonly string[];
  targetingOf(id: string): Targeting | undefined;
  canCast(id: string, target?: AbilityTarget): { readonly ok: true } | { readonly ok: false; readonly reason: AbilityRejection };
  hasDefenseAt(cell: CellCoord): boolean;
  send(cmd: GameCommand): void;
  /** Avisa de que se empieza a elegir objetivo (para soltar el objeto que se estaba colocando). */
  onBegin?(): void;
}

/**
 * Lanzamiento de poderes: los que no piden objetivo se lanzan al elegirlos; el perro pide un carril y la mano de
 * la abuela, un objeto y una casilla. Sin Phaser: los botones y las teclas llaman a los mismos métodos.
 * Solo emite comandos `castAbility`; la simulación vuelve a validar al aplicarlos.
 */
export class AbilityController {
  private state: AbilityState = { selecting: null, rejection: null };
  private serial = 0;
  private readonly listeners = new Set<(s: AbilityState) => void>();

  constructor(private readonly deps: AbilityDeps) {}

  get current(): AbilityState {
    return this.state;
  }

  get slots(): readonly string[] {
    return this.deps.slots;
  }

  onChange(fn: (s: AbilityState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Elige un poder. Elegir el que ya se estaba apuntando lo cancela. */
  choose(abilityId: string): void {
    if (!this.deps.slots.includes(abilityId)) return;
    if (this.state.selecting?.abilityId === abilityId) {
      this.cancel();
      return;
    }
    const targeting = this.deps.targetingOf(abilityId);
    if (targeting === undefined) return;
    this.cancel();
    if (targeting === 'none') {
      this.cast(abilityId);
      return;
    }
    // Ya se sabe que está en espera: no se entra a elegir objetivo para fallar después.
    const early = this.deps.canCast(abilityId, undefined);
    if (!early.ok && early.reason === 'cooldown') {
      this.reject(abilityId, 'cooldown');
      return;
    }
    this.deps.onBegin?.();
    this.deps.stack.push(ABILITY_CONTEXT);
    this.set({ selecting: { abilityId, stage: targeting === 'lane' ? 'lane' : 'from', from: null }, rejection: null });
  }

  chooseSlot(n: number): void {
    const id = this.deps.slots[n - 1];
    if (id !== undefined) this.choose(id);
  }

  /** Suelta la elección de objetivo. Devuelve false si no había ninguna. */
  cancel(): boolean {
    if (this.state.selecting === null) return false;
    this.deps.stack.pop(ABILITY_CONTEXT);
    this.set({ selecting: null });
    return true;
  }

  /** El jugador señala una casilla (clic, toque o Enter con el cursor) mientras elige objetivo. */
  pick(cell: CellCoord): void {
    const sel = this.state.selecting;
    if (!sel) return;
    const here = { row: cell.row, col: cell.col };
    if (sel.stage === 'lane') {
      this.finish(sel.abilityId, { lane: here.row });
    } else if (sel.stage === 'from') {
      if (!this.deps.hasDefenseAt(here)) {
        this.reject(sel.abilityId, 'invalid_target');
        return;
      }
      this.set({ selecting: { abilityId: sel.abilityId, stage: 'to', from: here }, rejection: null });
    } else if (sel.from) {
      this.finish(sel.abilityId, { cell: sel.from, to: here });
    }
  }

  private finish(abilityId: string, target: AbilityTarget): void {
    const result = this.deps.canCast(abilityId, target);
    if (!result.ok) {
      this.reject(abilityId, result.reason);
      return;
    }
    this.deps.send({ type: 'castAbility', abilityId, target });
    this.cancel();
  }

  private cast(abilityId: string): void {
    const result = this.deps.canCast(abilityId);
    if (!result.ok) {
      this.reject(abilityId, result.reason);
      return;
    }
    this.deps.send({ type: 'castAbility', abilityId });
  }

  private reject(abilityId: string, reason: AbilityRejection): void {
    this.set({ rejection: { abilityId, reason, serial: ++this.serial } });
  }

  private set(patch: Partial<AbilityState>): void {
    this.state = { ...this.state, ...patch };
    for (const fn of [...this.listeners]) fn(this.state);
  }
}

/** Ranura (1..6) de una tecla de poder: Q W E R T Y. */
const PAD_SLOTS: Readonly<Record<string, number>> = { 'Pad:X': 1, 'Pad:Y': 2, 'Pad:LT': 3, 'Pad:RT': 4, 'Pad:RightStickLeft': 5, 'Pad:RightStickRight': 6 };

export function slotOfAbilityControl(control: string): number | null {
  const pad = PAD_SLOTS[control];
  if (pad !== undefined) return pad;
  const i = 'QWERTY'.indexOf(control.replace(/^Key:Key/, ''));
  return control.startsWith('Key:Key') && i >= 0 ? i + 1 : null;
}
