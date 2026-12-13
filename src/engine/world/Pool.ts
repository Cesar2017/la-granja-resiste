import { GameError } from '../core/errors';

/**
 * Pool de objetos reutilizables para bucles calientes (proyectiles, partículas, vistas).
 * acquire() reutiliza un objeto libre o crea uno nuevo; release() lo devuelve tras reset().
 */
export class Pool<T extends object> {
  private readonly free: T[] = [];
  private readonly inUse = new Set<T>();
  private createdCount = 0;

  constructor(
    private readonly factory: () => T,
    private readonly reset: (item: T) => void = () => {},
    prewarm = 0,
  ) {
    for (let i = 0; i < prewarm; i++) this.free.push(this.make());
  }

  acquire(): T {
    const item = this.free.pop() ?? this.make();
    this.inUse.add(item);
    return item;
  }

  release(item: T): void {
    if (!this.inUse.delete(item)) throw new GameError('pool/bad_release', 'El objeto no pertenece al pool o ya fue liberado');
    this.reset(item);
    this.free.push(item);
  }

  /** Objetos creados en total (no decrece). Estable = sin fugas. */
  get created(): number {
    return this.createdCount;
  }

  get active(): number {
    return this.inUse.size;
  }

  get available(): number {
    return this.free.length;
  }

  private make(): T {
    this.createdCount += 1;
    return this.factory();
  }
}
