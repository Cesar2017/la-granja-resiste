interface Entry<T> {
  readonly at: number;
  readonly item: T;
}

/**
 * Cola de apariciones con tiempo propio: `schedule(offset, item)` y `advance(dt)` devuelve lo que ya toca, en
 * orden de aparición (y de inserción si coinciden). El tiempo es de simulación, nunca del reloj del navegador.
 */
export class SpawnQueue<T> {
  private entries: Entry<T>[] = [];
  private now = 0;

  get size(): number {
    return this.entries.length;
  }

  get empty(): boolean {
    return this.entries.length === 0;
  }

  /** Programa `item` para dentro de `offset` segundos. */
  schedule(offset: number, item: T): void {
    const at = this.now + Math.max(0, offset);
    let i = this.entries.length;
    while (i > 0 && (this.entries[i - 1]?.at ?? 0) > at) i--;
    this.entries.splice(i, 0, { at, item });
  }

  advance(dt: number): T[] {
    this.now += dt;
    const due: T[] = [];
    while (this.entries.length > 0 && (this.entries[0]?.at ?? Infinity) <= this.now + 1e-9) {
      const e = this.entries.shift();
      if (e) due.push(e.item);
    }
    return due;
  }

  clear(): void {
    this.entries = [];
  }
}
