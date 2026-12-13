import type { CellCoord } from '../../engine/grid/Grid';
import type { PlacementFailure, PlacementResult } from '../../engine/grid/PlacementRules';
import type { GameCommand } from '../session/commands';

/** Ids de los contextos de entrada de la colocación (definidos en `input-contexts.json`). */
export const PLACEMENT_CONTEXTS = { placement: 'ObjectPlacement', inspection: 'ObjectInspection' } as const;

export interface PlacementState {
  /** Objeto elegido en la barra, o null si no se está colocando nada. */
  readonly placing: string | null;
  /** Cursor de casillas del teclado (null mientras se usa el puntero). */
  readonly cursor: CellCoord | null;
  /** Casilla con una defensa abierta en el panel de inspección. */
  readonly inspected: CellCoord | null;
  /** Último intento fallido (la vista muestra el motivo un momento). `serial` distingue intentos iguales seguidos. */
  readonly rejection: { readonly reason: PlacementFailure; readonly cell: CellCoord; readonly serial: number } | null;
}

export interface PlacementDeps {
  /** Pila de contextos de entrada (solo lo que necesita: apilar y retirar). */
  readonly stack: { push(id: string): void; pop(id: string): boolean };
  /** Ranuras de la barra, en orden (la tecla 1 elige la primera). */
  readonly slots: readonly string[];
  readonly rows: number;
  readonly cols: number;
  canPlace(defId: string, cell: CellCoord): PlacementResult;
  /** ¿Hay una defensa en la casilla? (para inspeccionar). */
  hasDefenseAt(cell: CellCoord): boolean;
  send(cmd: GameCommand): void;
}

/**
 * Estado de la interacción de colocación e inspección: qué objeto está elegido, el cursor del teclado y el panel
 * de inspección. Sin Phaser ni proyección: las acciones de entrada y los botones de la interfaz llaman a los
 * mismos métodos. Solo emite comandos (`place`, `remove`); nunca toca la simulación.
 */
export class PlacementController {
  private state: PlacementState = { placing: null, cursor: null, inspected: null, rejection: null };
  private serial = 0;
  private readonly listeners = new Set<(s: PlacementState) => void>();

  constructor(private readonly deps: PlacementDeps) {}

  get current(): PlacementState {
    return this.state;
  }

  get slots(): readonly string[] {
    return this.deps.slots;
  }

  onChange(fn: (s: PlacementState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Elige un objeto de la barra; elegir el que ya estaba elegido lo suelta (alternar). */
  choose(defId: string): void {
    if (!this.deps.slots.includes(defId)) return;
    if (this.state.placing === defId) {
      this.cancel();
      return;
    }
    this.closeInspection();
    if (this.state.placing === null) this.deps.stack.push(PLACEMENT_CONTEXTS.placement);
    this.set({ placing: defId, rejection: null });
  }

  /** Elige el objeto de la ranura `n` (1..8, como las teclas). Una ranura vacía no hace nada. */
  chooseSlot(n: number): void {
    const id = this.deps.slots[n - 1];
    if (id !== undefined) this.choose(id);
  }

  /** Elige el objeto siguiente (`+1`) o anterior (`-1`) de la barra, dando la vuelta (botones LB/RB del mando). */
  stepSlot(delta: 1 | -1): void {
    const n = this.deps.slots.length;
    if (n === 0) return;
    const at = this.state.placing === null ? -1 : this.deps.slots.indexOf(this.state.placing);
    const next = at < 0 ? (delta > 0 ? 0 : n - 1) : (at + delta + n) % n;
    const id = this.deps.slots[next];
    if (id !== undefined && id !== this.state.placing) this.choose(id);
  }

  /** Suelta el objeto elegido. Devuelve false si no había ninguno. */
  cancel(): boolean {
    if (this.state.placing === null) return false;
    this.deps.stack.pop(PLACEMENT_CONTEXTS.placement);
    this.set({ placing: null, rejection: null });
    return true;
  }

  /**
   * Intenta colocar el objeto elegido en `cell`. Si no se puede, sigue elegido y la vista recibe el motivo.
   * Si se puede, envía el comando (la simulación lo valida otra vez al aplicarlo) y suelta el objeto salvo que `keep`.
   * Devuelve null si no había objeto elegido.
   */
  place(cell: CellCoord, keep = false): PlacementResult | null {
    const defId = this.state.placing;
    if (defId === null) return null;
    const result = this.deps.canPlace(defId, cell);
    if (!result.ok) {
      this.set({ rejection: { reason: result.reason, cell: { row: cell.row, col: cell.col }, serial: ++this.serial } });
      return result;
    }
    this.deps.send({ type: 'place', defId, cell: { row: cell.row, col: cell.col } });
    if (!keep) this.cancel();
    return result;
  }

  /** Coloca en la casilla del cursor del teclado. */
  placeAtCursor(keep = false): PlacementResult | null {
    const cell = this.state.cursor;
    return cell ? this.place(cell, keep) : null;
  }

  // ── cursor de casillas ───────────────────────────────────────────────────────────────────

  /** Mueve el cursor (la primera vez aparece en el centro del tablero). */
  moveCursor(dRow: number, dCol: number): void {
    const { rows, cols } = this.deps;
    const from = this.state.cursor;
    if (!from) {
      this.set({ cursor: { row: Math.floor(rows / 2), col: Math.floor(cols / 2) } });
      return;
    }
    const row = Math.min(rows - 1, Math.max(0, from.row + dRow));
    const col = Math.min(cols - 1, Math.max(0, from.col + dCol));
    if (row !== from.row || col !== from.col) this.set({ cursor: { row, col } });
  }

  /** Oculta el cursor del teclado (el jugador volvió al puntero). */
  hideCursor(): void {
    if (this.state.cursor) this.set({ cursor: null });
  }

  // ── inspección ───────────────────────────────────────────────────────────────────────────

  /** Abre el panel si la casilla tiene una defensa; si no, lo cierra. */
  inspect(cell: CellCoord | null): void {
    if (this.state.placing !== null) return;
    if (!cell || !this.deps.hasDefenseAt(cell)) {
      this.closeInspection();
      return;
    }
    if (this.state.inspected === null) this.deps.stack.push(PLACEMENT_CONTEXTS.inspection);
    this.set({ inspected: { row: cell.row, col: cell.col } });
  }

  closeInspection(): boolean {
    if (this.state.inspected === null) return false;
    this.deps.stack.pop(PLACEMENT_CONTEXTS.inspection);
    this.set({ inspected: null });
    return true;
  }

  /** Retira la defensa inspeccionada (sin devolución) y cierra el panel. */
  removeInspected(): boolean {
    const cell = this.state.inspected;
    if (!cell) return false;
    this.deps.send({ type: 'remove', cell });
    this.closeInspection();
    return true;
  }

  /** La defensa inspeccionada desapareció (destruida o retirada por otra vía): se cierra el panel. */
  notifyRemoved(cell: CellCoord): void {
    const i = this.state.inspected;
    if (i && i.row === cell.row && i.col === cell.col) this.closeInspection();
  }

  private set(patch: Partial<PlacementState>): void {
    this.state = { ...this.state, ...patch };
    for (const fn of [...this.listeners]) fn(this.state);
  }
}

/** Ranura (1..8) de una tecla numérica (`Key:Digit3` o `Key:Numpad3`); null si no es una. */
export function slotOfControl(control: string): number | null {
  const m = /^Key:(?:Digit|Numpad)([1-9])$/.exec(control);
  return m?.[1] ? Number(m[1]) : null;
}
