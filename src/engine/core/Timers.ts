import { GameError } from './errors';

export type TimerId = number & { readonly __brand: 'TimerId' };

interface TimerEntry {
  readonly id: TimerId;
  remaining: number;
  readonly interval: number; // 0 = una sola vez
  readonly fn: () => void;
}

/** Temporizadores de simulación (segundos de simulación, no de pared). Sustituyen a setTimeout/setInterval. */
export class Timers {
  private entries: TimerEntry[] = [];
  private nextId = 1;

  after(sec: number, fn: () => void): TimerId {
    return this.add(sec, 0, fn);
  }

  every(sec: number, fn: () => void): TimerId {
    if (!(sec > 0)) throw new GameError('timers/bad_interval', 'El intervalo debe ser > 0', { sec });
    return this.add(sec, sec, fn);
  }

  cancel(id: TimerId): void {
    this.entries = this.entries.filter((e) => e.id !== id);
  }

  clear(): void {
    this.entries = [];
  }

  get size(): number {
    return this.entries.length;
  }

  /** Avanza dt segundos de simulación. Los disparos ocurren en orden de creación. */
  update(dt: number): void {
    const snapshot = this.entries.slice();
    for (const e of snapshot) {
      if (!this.entries.includes(e)) continue; // cancelado por un callback anterior
      e.remaining -= dt;
      while (e.remaining <= 1e-9) {
        e.fn();
        if (!this.entries.includes(e)) break; // se canceló a sí mismo
        if (e.interval === 0) {
          this.cancel(e.id);
          break;
        }
        e.remaining += e.interval;
      }
    }
  }

  private add(sec: number, interval: number, fn: () => void): TimerId {
    const id = this.nextId++ as TimerId;
    this.entries.push({ id, remaining: Math.max(sec, 0), interval, fn });
    return id;
  }
}
