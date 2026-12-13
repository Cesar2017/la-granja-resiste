import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/core/Rng';

const take = (r: Rng, n: number): number[] => Array.from({ length: n }, () => r.next());

describe('Rng', () => {
  it('la misma semilla da la misma secuencia', () => {
    expect(take(new Rng(42), 100)).toEqual(take(new Rng(42), 100));
  });

  it('semillas distintas dan secuencias distintas', () => {
    expect(take(new Rng(1), 10)).not.toEqual(take(new Rng(2), 10));
  });

  it('next está en [0,1) y es razonablemente uniforme', () => {
    const r = new Rng(7);
    let sum = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(sum / n).toBeGreaterThan(0.48);
    expect(sum / n).toBeLessThan(0.52);
  });

  it('int incluye ambos extremos y respeta el rango', () => {
    const r = new Rng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it('int lanza con rango inválido', () => {
    expect(() => new Rng(1).int(5, 2)).toThrow();
    expect(() => new Rng(1).int(1.5, 3)).toThrow();
  });

  it('pick elige un elemento y lanza con lista vacía', () => {
    const r = new Rng(9);
    expect(['a', 'b', 'c']).toContain(r.pick(['a', 'b', 'c']));
    expect(() => r.pick([])).toThrow();
  });

  it('fork es determinista, distinto por nombre e independiente del consumo del padre', () => {
    const a = new Rng(5);
    const b = new Rng(5);
    take(b, 50); // b consume; a no
    expect(take(a.fork('olas'), 10)).toEqual(take(b.fork('olas'), 10));
    expect(take(a.fork('olas'), 10)).not.toEqual(take(a.fork('migas'), 10));
  });
});
