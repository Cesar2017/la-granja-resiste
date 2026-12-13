export interface SystemTiming {
  readonly id: string;
  /** Media por llamada en la ventana (ms). */
  readonly avgMs: number;
  /** Peor llamada de la ventana (ms). */
  readonly maxMs: number;
  /** Suma en la ventana (ms). */
  readonly totalMs: number;
  readonly calls: number;
}

interface Acc {
  total: number;
  max: number;
  calls: number;
}

/**
 * Cronómetro por sistema (SYSTEMS_SPECIFICATION §24, `Profiler.mark`). Acumula tiempos en una ventana; `snapshot()` los
 * devuelve ordenados de más a menos costosos y `reset()` abre una ventana nueva. Medir no cambia el estado de la
 * simulación (solo lee un reloj), así que la partida sigue siendo determinista con o sin Profiler.
 */
export class Profiler {
  private readonly acc = new Map<string, Acc>();

  /** @param now reloj en milisegundos (por defecto `performance.now`). */
  constructor(readonly now: () => number = () => performance.now()) {}

  record(id: string, ms: number): void {
    const a = this.acc.get(id);
    if (a) {
      a.total += ms;
      a.calls += 1;
      if (ms > a.max) a.max = ms;
    } else this.acc.set(id, { total: ms, max: ms, calls: 1 });
  }

  /** Mide `fn` y lo apunta con el nombre `id`. */
  measure<T>(id: string, fn: () => T): T {
    const t0 = this.now();
    try {
      return fn();
    } finally {
      this.record(id, this.now() - t0);
    }
  }

  snapshot(): SystemTiming[] {
    return [...this.acc.entries()]
      .map(([id, a]) => ({ id, avgMs: a.total / a.calls, maxMs: a.max, totalMs: a.total, calls: a.calls }))
      .sort((x, y) => y.totalMs - x.totalMs);
  }

  reset(): void {
    this.acc.clear();
  }
}
