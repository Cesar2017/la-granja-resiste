import type { CellCoord } from '../../engine/grid/Grid';

/** Dirección de un rastro al cruzar una casilla: W = recto hacia el granero; NW = al carril de arriba; SW = al de abajo. */
export type TrailDir = 'W' | 'NW' | 'SW';
export const TRAIL_DIRS: readonly TrailDir[] = ['W', 'NW', 'SW'];

/** Quién escribe en el campo (solo para estadísticas y la representación). */
export type TrailSource = 'worker' | 'level' | 'avalanche' | 'queen';
export type EraseSource = 'sprinkler' | 'smoke' | 'chalk' | 'queen' | 'author' | 'debug' | 'spores';

const DIR_INDEX: Readonly<Record<TrailDir, number>> = { W: 0, NW: 1, SW: 2 };
const CHANNELS = 3;
/** Por debajo de esta intensidad el rastro se considera evaporado. */
export const EVAPORATED = 0.002;
/** Cambio mínimo de intensidad (respecto a lo último notificado) para marcar la casilla como sucia. */
const DIRTY_STEP = 0.02;

/**
 * Campo de feromonas (SYSTEMS_SPECIFICATION §7.1): intensidad 0..1 por casilla y dirección en un `Float32Array`.
 * La consulta de decisión es O(1); no hay difusión entre casillas (decisión de legibilidad).
 * No usa RNG ni tiempo real: avanza solo con `decay(dt)`.
 */
export class PheromoneField {
  private readonly data: Float32Array;
  /** Última intensidad que la vista conoce, para marcar suciedad por cambios apreciables. */
  private readonly shown: Float32Array;
  private readonly noDeposit: Uint8Array;
  private readonly dirtyCells = new Set<number>();
  private versionCounter = 0;

  constructor(
    readonly rows: number,
    readonly cols: number,
  ) {
    this.data = new Float32Array(rows * cols * CHANNELS);
    this.shown = new Float32Array(rows * cols * CHANNELS);
    this.noDeposit = new Uint8Array(rows * cols);
  }

  /** Aumenta con cada cambio real del campo. */
  get version(): number {
    return this.versionCounter;
  }

  inBounds(c: CellCoord): boolean {
    return c.row >= 0 && c.row < this.rows && c.col >= 0 && c.col < this.cols;
  }

  cellIndex(c: CellCoord): number {
    return c.row * this.cols + c.col;
  }

  /** Intensidad 0..1 de la dirección `d` en la casilla `c` (0 fuera del tablero). */
  get(c: CellCoord, d: TrailDir): number {
    if (!this.inBounds(c)) return 0;
    return this.data[this.cellIndex(c) * CHANNELS + DIR_INDEX[d]] ?? 0;
  }

  /** Suma `amount` a la intensidad (satura a 1). Devuelve false si la casilla no admite depósito o está fuera. */
  deposit(c: CellCoord, d: TrailDir, amount: number, _source: TrailSource): boolean {
    if (!this.inBounds(c) || amount <= 0 || this.noDeposit[this.cellIndex(c)] === 1) return false;
    const i = this.cellIndex(c) * CHANNELS + DIR_INDEX[d];
    this.data[i] = Math.min(1, (this.data[i] ?? 0) + amount);
    this.touch(this.cellIndex(c));
    return true;
  }

  /** Fija la intensidad a `max(actual, value)`; usado por los rastros de diseño (no ignora `blockedDeposit`). */
  raise(c: CellCoord, d: TrailDir, value: number): void {
    if (!this.inBounds(c)) return;
    const i = this.cellIndex(c) * CHANNELS + DIR_INDEX[d];
    if (value > (this.data[i] ?? 0)) {
      this.data[i] = Math.min(1, value);
      this.touch(this.cellIndex(c));
    }
  }

  /** Borra los tres canales de las casillas dadas. Devuelve cuántas casillas tenían rastro. */
  erase(cells: Iterable<CellCoord>, _source: EraseSource): number {
    let erased = 0;
    for (const c of cells) {
      if (!this.inBounds(c)) continue;
      const base = this.cellIndex(c) * CHANNELS;
      let had = false;
      for (let k = 0; k < CHANNELS; k++) {
        if ((this.data[base + k] ?? 0) > 0) {
          this.data[base + k] = 0;
          had = true;
        }
      }
      if (had) {
        erased++;
        this.touch(this.cellIndex(c));
      }
    }
    return erased;
  }

  /** Borra todo el campo (humo del fogón). */
  eraseAll(_source: EraseSource): number {
    let erased = 0;
    for (let cell = 0; cell < this.rows * this.cols; cell++) {
      const base = cell * CHANNELS;
      let had = false;
      for (let k = 0; k < CHANNELS; k++) {
        if ((this.data[base + k] ?? 0) > 0) {
          this.data[base + k] = 0;
          had = true;
        }
      }
      if (had) {
        erased++;
        this.touch(cell);
      }
    }
    return erased;
  }

  /** Evaporación exponencial: `I *= 0.5^(dt / halfLife)`. Lo que cae bajo `EVAPORATED` se pone a 0. */
  decay(dt: number, halfLife: number): void {
    if (dt <= 0 || halfLife <= 0) return;
    const factor = Math.pow(0.5, dt / halfLife);
    let changed = false;
    for (let cell = 0; cell < this.rows * this.cols; cell++) {
      let touched = false;
      for (let k = 0; k < CHANNELS; k++) {
        const i = cell * CHANNELS + k;
        const v = this.data[i] ?? 0;
        if (v === 0) continue;
        const next = v * factor;
        this.data[i] = next < EVAPORATED ? 0 : next;
        changed = true;
        if (Math.abs((this.data[i] ?? 0) - (this.shown[i] ?? 0)) >= DIRTY_STEP || this.data[i] === 0) touched = true;
      }
      if (touched) this.markDirty(cell);
    }
    if (changed) this.versionCounter++;
  }

  /** Impide (o permite) que se deposite feromona en la casilla: la tiza (Fase 4). */
  setBlockedDeposit(c: CellCoord, on: boolean): void {
    if (this.inBounds(c)) this.noDeposit[this.cellIndex(c)] = on ? 1 : 0;
  }

  isDepositBlocked(c: CellCoord): boolean {
    return this.inBounds(c) && this.noDeposit[this.cellIndex(c)] === 1;
  }

  /** Índices de casilla cambiados desde el último `clearDirty()` (para el redibujado incremental de la vista). */
  dirty(): ReadonlySet<number> {
    return this.dirtyCells;
  }

  clearDirty(): void {
    this.dirtyCells.clear();
  }

  cellOfIndex(index: number): CellCoord {
    return { row: Math.floor(index / this.cols), col: index % this.cols };
  }

  /** Suma de toda la intensidad (para pruebas y estadísticas). */
  total(): number {
    let sum = 0;
    for (const v of this.data) sum += v;
    return sum;
  }

  /** Copia de los valores crudos (hash de estado y pruebas de determinismo). */
  snapshot(): Float32Array {
    return new Float32Array(this.data);
  }

  private touch(cell: number): void {
    this.versionCounter++;
    this.markDirty(cell);
  }

  private markDirty(cell: number): void {
    this.dirtyCells.add(cell);
    for (let k = 0; k < CHANNELS; k++) this.shown[cell * CHANNELS + k] = this.data[cell * CHANNELS + k] ?? 0;
  }
}
