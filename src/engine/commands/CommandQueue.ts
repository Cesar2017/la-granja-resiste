/**
 * Cola FIFO de comandos del jugador (ARCHITECTURE §4, principio 3 del SKILL: Entrada → Acción → Comando).
 * La entrada encola entre ticks; la simulación la vacía al inicio de cada tick (CommandApplySystem).
 * Genérica: el tipo de comando lo define `game`. Sin tiempo real ni RNG: el orden de llegada es el orden de aplicación.
 */
export class CommandQueue<C> {
  private items: C[] = [];

  get size(): number {
    return this.items.length;
  }

  enqueue(cmd: C): void {
    this.items.push(cmd);
  }

  /** Devuelve los comandos pendientes en orden de llegada y deja la cola vacía. Los encolados mientras se aplican esperan al siguiente tick. */
  drain(): C[] {
    const out = this.items;
    this.items = [];
    return out;
  }

  clear(): void {
    this.items = [];
  }
}
