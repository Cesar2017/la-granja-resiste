import type { Logger } from './Logger';

export type Unsubscribe = () => void;
type Handler<T> = (payload: T) => void;

/**
 * Bus de eventos tipado.
 * - emit: entrega inmediata.
 * - queue: se entrega en flush(). Lo encolado durante un flush se entrega en el siguiente.
 * Con logger, un manejador que lanza se registra y no impide que los demás reciban el evento;
 * sin logger, el error se propaga.
 */
export class EventBus<E extends Record<string, unknown>> {
  private readonly handlers = new Map<keyof E, Handler<never>[]>();
  private pending: Array<{ k: keyof E; p: E[keyof E] }> = [];

  constructor(private readonly logger?: Logger) {}

  on<K extends keyof E>(k: K, fn: Handler<E[K]>): Unsubscribe {
    const list = this.handlers.get(k) ?? [];
    list.push(fn as Handler<never>);
    this.handlers.set(k, list);
    return () => {
      const current = this.handlers.get(k);
      if (!current) return;
      const i = current.indexOf(fn as Handler<never>);
      // Copia al borrar para no alterar una iteración en curso.
      if (i >= 0) this.handlers.set(k, current.filter((_, idx) => idx !== i));
    };
  }

  emit<K extends keyof E>(k: K, p: E[K]): void {
    const list = this.handlers.get(k);
    if (!list) return;
    for (const fn of list) {
      try {
        (fn as Handler<E[K]>)(p);
      } catch (err) {
        if (this.logger) this.logger.error(`Error en manejador de evento "${String(k)}"`, err);
        else throw err;
      }
    }
  }

  queue<K extends keyof E>(k: K, p: E[K]): void {
    this.pending.push({ k, p });
  }

  flush(): void {
    if (this.pending.length === 0) return;
    const batch = this.pending;
    this.pending = [];
    for (const ev of batch) this.emit(ev.k, ev.p);
  }

  get queuedCount(): number {
    return this.pending.length;
  }

  clear(): void {
    this.handlers.clear();
    this.pending = [];
  }
}
