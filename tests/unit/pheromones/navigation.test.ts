import { describe, expect, it } from 'vitest';
import { PheromoneField, decideNavigation } from '../../../src/game/pheromones';

const P = { followThreshold: 0.15, straightBias: 1.25 };
const c = (row: number, col: number) => ({ row, col });

describe('decideNavigation', () => {
  it('sin rastro va recto', () => {
    const f = new PheromoneField(5, 9);
    expect(decideNavigation(f, c(2, 4), P)).toEqual({ dir: 'W', targetRow: 2, score: 0 });
  });

  it('sigue un rastro hacia arriba o hacia abajo cuando supera el umbral', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'NW', 0.5);
    expect(decideNavigation(f, c(2, 4), P)).toMatchObject({ dir: 'NW', targetRow: 1 });
    const g = new PheromoneField(5, 9);
    g.raise(c(2, 4), 'SW', 0.5);
    expect(decideNavigation(g, c(2, 4), P)).toMatchObject({ dir: 'SW', targetRow: 3 });
  });

  it('el umbral de seguimiento: justo por debajo va recto, justo en él gira', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'NW', 0.14);
    expect(decideNavigation(f, c(2, 4), P).dir).toBe('W');
    const g = new PheromoneField(5, 9);
    g.raise(c(2, 4), 'NW', 0.15);
    expect(decideNavigation(g, c(2, 4), P).dir).toBe('NW');
  });

  it('el sesgo recto (1.25) mantiene recto si el rastro lateral no lo supera', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'W', 0.4); // 0.4 × 1.25 = 0.5
    f.raise(c(2, 4), 'NW', 0.45);
    expect(decideNavigation(f, c(2, 4), P).dir).toBe('W');
    f.raise(c(2, 4), 'NW', 0.55);
    expect(decideNavigation(f, c(2, 4), P).dir).toBe('NW');
  });

  it('un empate con recto gana recto', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'W', 0.4);
    f.raise(c(2, 4), 'NW', 0.4 * 1.25);
    expect(decideNavigation(f, c(2, 4), { followThreshold: 0.15, straightBias: 1.25 }).dir).toBe('W');
  });

  it('descarta carriles fuera del tablero', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(0, 4), 'NW', 1);
    expect(decideNavigation(f, c(0, 4), P).dir).toBe('W');
    f.raise(c(4, 4), 'SW', 1);
    expect(decideNavigation(f, c(4, 4), P).dir).toBe('W');
  });

  it('descarta carriles no transitables', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'NW', 1);
    expect(decideNavigation(f, c(2, 4), P, (row) => row !== 1).dir).toBe('W');
  });

  it('dos rastros laterales iguales los decide tieBreak (por defecto, arriba)', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'NW', 0.6);
    f.raise(c(2, 4), 'SW', 0.6);
    expect(decideNavigation(f, c(2, 4), P).dir).toBe('NW');
    expect(decideNavigation(f, c(2, 4), P, () => true, () => false).dir).toBe('SW');
  });

  it('el más intenso gana entre los dos laterales', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'NW', 0.5);
    f.raise(c(2, 4), 'SW', 0.7);
    expect(decideNavigation(f, c(2, 4), P).dir).toBe('SW');
  });

  it('es pura: no modifica el campo', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 4), 'NW', 0.5);
    const before = f.snapshot();
    const version = f.version;
    decideNavigation(f, c(2, 4), P);
    expect(f.snapshot()).toEqual(before);
    expect(f.version).toBe(version);
  });
});
