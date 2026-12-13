import type { Rng } from '../core/Rng';

export interface BudgetEntry {
  readonly id: string;
  /** Peso relativo en el sorteo (> 0). */
  readonly weight: number;
  /** Coste que descuenta del presupuesto (la `threat` de la hormiga). */
  readonly cost: number;
}

/**
 * Rellena un presupuesto de amenaza eligiendo del `pool` con pesos (SYSTEMS_SPECIFICATION §13). Cada elección
 * descuenta su coste; termina cuando ya no cabe ninguna. Determinista con el `Rng` recibido. Nunca se pasa del presupuesto.
 */
export function composeBudget(budget: number, pool: readonly BudgetEntry[], rng: Rng): string[] {
  const out: string[] = [];
  let left = budget;
  for (;;) {
    const fits = pool.filter((e) => e.cost <= left && e.weight > 0 && e.cost > 0);
    if (fits.length === 0) return out;
    const total = fits.reduce((sum, e) => sum + e.weight, 0);
    let roll = rng.next() * total;
    let chosen = fits[fits.length - 1];
    for (const e of fits) {
      roll -= e.weight;
      if (roll < 0) {
        chosen = e;
        break;
      }
    }
    if (!chosen) return out;
    out.push(chosen.id);
    left -= chosen.cost;
  }
}
