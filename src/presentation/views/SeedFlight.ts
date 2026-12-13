import type { MatchSession } from '../../game/session';
import { PuppetView, type PuppetDeps } from './PuppetView';

/** Dónde acaba la semilla: el icono de granos del HUD (arriba, a la izquierda del contador). */
export const GRAIN_TARGET = { x: 818, y: 36 };
/** Duración del vuelo (s) y altura del arco (px). */
const FLIGHT = 0.9;
const ARC = 70;
const MAX_FLYING = 24;
const SEED_SCALE = 0.5;
const DEPTH = 950;

interface Flight {
  readonly view: PuppetView;
  readonly fromX: number;
  readonly fromY: number;
  t: number;
}

/**
 * Cada vez que un productor entrega granos (`defense/produced`) sale de él una semilla dorada que sube hacia el
 * contador de granos con la animación `fx_semilla` (6 fotogramas). Es solo decoración: los granos ya están en la
 * cartera; la semilla anuncia de dónde vinieron. Solo lee eventos de la simulación.
 */
export class SeedFlight {
  private readonly flights: Flight[] = [];
  private readonly off: () => void;

  constructor(
    private readonly deps: PuppetDeps,
    session: MatchSession,
    /** Posición en pantalla de la defensa (null si ya no tiene vista). */
    private readonly positionOf: (defenseId: number) => { x: number; y: number } | null,
  ) {
    this.off = session.events.on('defense/produced', (e) => this.launch(e.id as unknown as number));
  }

  get count(): number {
    return this.flights.length;
  }

  private launch(defenseId: number): void {
    if (this.flights.length >= MAX_FLYING) return;
    const at = this.positionOf(defenseId);
    if (!at) return;
    const view = new PuppetView(this.deps, 'fx_semilla', { scale: SEED_SCALE, depth: DEPTH });
    view.setState('flying');
    view.setPosition(at.x, at.y);
    this.flights.push({ view, fromX: at.x, fromY: at.y, t: 0 });
  }

  /** Avanza los vuelos `dt` segundos (tiempo real). */
  update(dt: number): void {
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      if (!f) continue;
      f.t += dt / FLIGHT;
      if (f.t >= 1) {
        f.view.destroy();
        this.flights.splice(i, 1);
        continue;
      }
      const k = f.t * f.t * (3 - 2 * f.t); // suavizado de salida y llegada
      const x = f.fromX + (GRAIN_TARGET.x - f.fromX) * k;
      const y = f.fromY + (GRAIN_TARGET.y - f.fromY) * k - Math.sin(f.t * Math.PI) * ARC;
      f.view.setPosition(x, y);
      f.view.image.setAlpha(f.t > 0.85 ? (1 - f.t) / 0.15 : 1);
    }
  }

  destroy(): void {
    this.off();
    for (const f of this.flights) f.view.destroy();
    this.flights.length = 0;
  }
}
