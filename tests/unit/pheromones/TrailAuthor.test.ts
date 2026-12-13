import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/engine/core/Rng';
import { PheromoneField, TrailAuthor, type Trail } from '../../../src/game/pheromones';

const ROWS = 5;
const COLS = 9;
const make = (): TrailAuthor => new TrailAuthor(new PheromoneField(ROWS, COLS));

function endLane(t: Trail): number {
  let lane = t.cells[0]?.c.row ?? 0;
  for (const s of t.cells) lane += s.d === 'NW' ? -1 : s.d === 'SW' ? 1 : 0;
  return lane;
}

describe('TrailAuthor.planCrossingPath', () => {
  it('empieza en el lado del nido y recorre todas las columnas hasta el granero', () => {
    const t = make().planCrossingPath(2, 2, new Rng(1));
    expect(t.cells).toHaveLength(COLS);
    expect(t.cells[0]?.c.col).toBe(COLS - 1);
    expect(t.cells.at(-1)?.c.col).toBe(0);
    expect(t.cells[0]?.c.row).toBe(2);
  });

  it('cruza exactamente `crossLanes` carriles y cada desvío es un paso de un carril', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const t = make().planCrossingPath(2, 2, new Rng(seed));
      expect(Math.abs(endLane(t) - 2)).toBe(2);
      expect(t.cells.filter((s) => s.d !== 'W')).toHaveLength(2);
      for (let i = 0; i < t.cells.length - 1; i++) {
        const cur = t.cells[i];
        const next = t.cells[i + 1];
        const delta = cur?.d === 'NW' ? -1 : cur?.d === 'SW' ? 1 : 0;
        expect(next?.c.row).toBe((cur?.c.row ?? 0) + delta);
      }
    }
  });

  it('nunca se sale del tablero y los desvíos no están en la primera ni en la última columna', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const lane = seed % ROWS;
      const t = make().planCrossingPath(lane, 1, new Rng(seed));
      for (const s of t.cells) {
        expect(s.c.row).toBeGreaterThanOrEqual(0);
        expect(s.c.row).toBeLessThan(ROWS);
      }
      expect(t.cells[0]?.d).toBe('W');
      expect(t.cells.at(-1)?.d).toBe('W');
    }
  });

  it('desde un borde solo cabe hacia el lado interior', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(endLane(make().planCrossingPath(0, 2, new Rng(seed)))).toBe(2);
      expect(endLane(make().planCrossingPath(4, 2, new Rng(seed)))).toBe(2);
    }
  });

  it('con espacio a ambos lados el RNG elige y se ven los dos sentidos', () => {
    const ends = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) ends.add(endLane(make().planCrossingPath(2, 1, new Rng(seed))));
    expect(ends).toEqual(new Set([1, 3]));
  });

  it('es determinista: misma semilla, mismo rastro', () => {
    expect(make().planCrossingPath(2, 2, new Rng(99))).toEqual(make().planCrossingPath(2, 2, new Rng(99)));
  });

  it('crossLanes = 0 da un rastro recto', () => {
    const t = make().planCrossingPath(3, 0, new Rng(1));
    expect(t.cells.every((s) => s.d === 'W' && s.c.row === 3)).toBe(true);
  });

  it('evita las casillas indicadas (reintentando) o falla con un error claro', () => {
    const avoid = [{ row: 2, col: 4 }];
    for (let seed = 1; seed <= 20; seed++) {
      const t = make().planCrossingPath(2, 1, new Rng(seed), { avoid });
      expect(t.cells.some((s) => s.c.row === 2 && s.c.col === 4)).toBe(false);
    }
    const all = Array.from({ length: COLS }, (_, col) => ({ row: 2, col }));
    expect(() => make().planCrossingPath(2, 0, new Rng(1), { avoid: all })).toThrow(/evite/);
  });

  it('rechaza entradas imposibles', () => {
    expect(() => make().planCrossingPath(5, 1, new Rng(1))).toThrow();
    expect(() => make().planCrossingPath(2, 3, new Rng(1))).toThrow();
    expect(() => make().planCrossingPath(2, -1, new Rng(1))).toThrow();
    expect(() => make().planCrossingPath(2, 8, new Rng(1))).toThrow();
  });
});

describe('TrailAuthor.author', () => {
  it('add escribe la intensidad del rastro sin bajar lo que ya hay', () => {
    const f = new PheromoneField(ROWS, COLS);
    const a = new TrailAuthor(f);
    f.raise({ row: 2, col: 8 }, 'W', 0.9);
    a.author({ id: 't', kind: 'level', intensity: 0.5, cells: [{ c: { row: 2, col: 8 }, d: 'W' }, { c: { row: 2, col: 7 }, d: 'NW' }] }, 'add');
    expect(f.get({ row: 2, col: 8 }, 'W')).toBeCloseTo(0.9, 6);
    expect(f.get({ row: 2, col: 7 }, 'NW')).toBeCloseTo(0.5, 6);
  });

  it('replace borra antes todo el campo (la Reina reescribe)', () => {
    const f = new PheromoneField(ROWS, COLS);
    const a = new TrailAuthor(f);
    f.raise({ row: 0, col: 0 }, 'W', 1);
    a.author({ id: 'q', kind: 'queen', intensity: 1, cells: [{ c: { row: 4, col: 4 }, d: 'W' }] }, 'replace');
    expect(f.get({ row: 0, col: 0 }, 'W')).toBe(0);
    expect(f.get({ row: 4, col: 4 }, 'W')).toBe(1);
  });

  it('un rastro planeado y escrito deja la intensidad en cada casilla del camino', () => {
    const f = new PheromoneField(ROWS, COLS);
    const a = new TrailAuthor(f);
    const trail = a.planCrossingPath(1, 2, new Rng(5), { intensity: 0.8 });
    a.author(trail, 'add');
    expect(f.total()).toBeCloseTo(0.8 * COLS, 4);
    for (const s of trail.cells) expect(f.get(s.c, s.d)).toBeCloseTo(0.8, 6);
  });
});
