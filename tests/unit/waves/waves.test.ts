import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/core/Rng';
import { composeBudget, SpawnQueue } from '../../../src/engine/waves';

describe('composeBudget', () => {
  const pool = [
    { id: 'obrera', weight: 3, cost: 1 },
    { id: 'soldado', weight: 1, cost: 2 },
  ];
  const costOf = (id: string): number => pool.find((p) => p.id === id)?.cost ?? 0;

  it('nunca se pasa del presupuesto y lo agota cuando algo cabe', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const ids = composeBudget(9, pool, new Rng(seed));
      const spent = ids.reduce((s, id) => s + costOf(id), 0);
      expect(spent).toBeLessThanOrEqual(9);
      expect(spent).toBe(9); // con una de coste 1 en el pool siempre se puede completar
    }
  });

  it('con la misma semilla da la misma composición; con otra, puede cambiar', () => {
    expect(composeBudget(12, pool, new Rng(7))).toEqual(composeBudget(12, pool, new Rng(7)));
    const seen = new Set(Array.from({ length: 20 }, (_, i) => composeBudget(12, pool, new Rng(i + 1)).join(',')));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('respeta los pesos aproximadamente', () => {
    const rng = new Rng(3);
    let obreras = 0;
    let soldados = 0;
    for (let i = 0; i < 200; i++) {
      for (const id of composeBudget(4, pool, rng)) {
        if (id === 'obrera') obreras++;
        else soldados++;
      }
    }
    expect(obreras).toBeGreaterThan(soldados);
  });

  it('ignora lo que no cabe, el peso 0 y un pool que no cabe nunca', () => {
    expect(composeBudget(1, [{ id: 'reina', weight: 1, cost: 40 }], new Rng(1))).toEqual([]);
    expect(composeBudget(5, [{ id: 'a', weight: 0, cost: 1 }], new Rng(1))).toEqual([]);
    expect(composeBudget(0, pool, new Rng(1))).toEqual([]);
  });
});

describe('SpawnQueue', () => {
  it('entrega cada elemento en su momento y en orden', () => {
    const q = new SpawnQueue<string>();
    q.schedule(2, 'c');
    q.schedule(0, 'a');
    q.schedule(1, 'b');
    expect(q.advance(0)).toEqual(['a']);
    expect(q.advance(0.5)).toEqual([]);
    expect(q.advance(0.5)).toEqual(['b']);
    expect(q.advance(1)).toEqual(['c']);
    expect(q.empty).toBe(true);
  });

  it('el tiempo es acumulado: los mismos pasos pequeños dan lo mismo que uno grande', () => {
    const run = (step: number): number => {
      const q = new SpawnQueue<number>();
      q.schedule(5, 1);
      let t = 0;
      while (q.advance(step).length === 0) t += step;
      return t + step;
    };
    expect(run(1 / 60)).toBeCloseTo(5, 1);
    expect(run(1 / 30)).toBeCloseTo(5, 1);
  });

  it('lo programado a la vez sale en orden de inserción', () => {
    const q = new SpawnQueue<string>();
    q.schedule(1, 'x');
    q.schedule(1, 'y');
    expect(q.advance(1)).toEqual(['x', 'y']);
  });
});
