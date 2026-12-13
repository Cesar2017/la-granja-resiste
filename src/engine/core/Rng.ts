import { GameError } from './errors';

/** FNV-1a de 32 bits: convierte un nombre en un entero para derivar sub-streams. */
function hashName(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** PRNG determinista (mulberry32). Nunca uses Math.random() en la simulación. */
export class Rng {
  private state: number;
  readonly seed: number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.state = this.seed;
  }

  /** Real en [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Entero en [a, b], ambos incluidos. */
  int(a: number, b: number): number {
    if (!Number.isInteger(a) || !Number.isInteger(b) || b < a) {
      throw new GameError('rng/bad_range', 'Rango entero inválido', { a, b });
    }
    return a + Math.floor(this.next() * (b - a + 1));
  }

  pick<T>(items: readonly T[]): T {
    const item = items[this.int(0, items.length - 1)];
    if (item === undefined) throw new GameError('rng/empty_pick', 'No se puede elegir de una lista vacía');
    return item;
  }

  /**
   * Sub-stream independiente por nombre. Depende solo de la semilla original y del nombre,
   * no de cuántos números se hayan consumido: añadir un sistema no altera los demás.
   */
  fork(name: string): Rng {
    return new Rng((this.seed ^ hashName(name)) >>> 0);
  }
}
