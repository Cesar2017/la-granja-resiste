import { describe, expect, it } from 'vitest';
import { Grid, cellEquals, type TerrainDef } from '../../../src/engine/grid/Grid';
import { makeEntityId } from '../../../src/engine/world/EntityId';

const TERRAINS: TerrainDef[] = [
  { id: 'pasto', buildable: true, walkable: true, visual: 'pasto' },
  { id: 'piedra', buildable: false, walkable: true, visual: 'piedra' },
  { id: 'charco', buildable: true, walkable: true, slow: { magnitude: 0.3, source: 'terrain' }, visual: 'charco' },
  { id: 'surco', buildable: true, walkable: true, allowedTags: ['cultivo'], visual: 'surco' },
];

const make = () => new Grid(5, 9, TERRAINS, 'pasto');

describe('Grid', () => {
  it('tiene 5×9 y todo es pasto por defecto', () => {
    const g = make();
    expect(g.rows).toBe(5);
    expect(g.cols).toBe(9);
    expect(g.terrain({ row: 2, col: 4 }).id).toBe('pasto');
  });

  it('inBounds respeta los límites y rechaza no enteros', () => {
    const g = make();
    expect(g.inBounds({ row: 0, col: 0 })).toBe(true);
    expect(g.inBounds({ row: 4, col: 8 })).toBe(true);
    expect(g.inBounds({ row: 5, col: 0 })).toBe(false);
    expect(g.inBounds({ row: 0, col: 9 })).toBe(false);
    expect(g.inBounds({ row: -1, col: 0 })).toBe(false);
    expect(g.inBounds({ row: 0.5, col: 0 })).toBe(false);
  });

  it('acceder fuera de límites lanza', () => {
    const g = make();
    expect(() => g.terrain({ row: 5, col: 0 })).toThrow();
    expect(() => g.occupant({ row: 0, col: 9 })).toThrow();
    expect(() => g.setOccupant({ row: -1, col: 0 }, null)).toThrow();
  });

  it('setTerrain cambia solo esa casilla y rechaza ids desconocidos', () => {
    const g = make();
    g.setTerrain({ row: 1, col: 3 }, 'charco');
    expect(g.terrain({ row: 1, col: 3 }).slow?.magnitude).toBe(0.3);
    expect(g.terrain({ row: 1, col: 4 }).id).toBe('pasto');
    expect(() => g.setTerrain({ row: 0, col: 0 }, 'lava')).toThrow();
  });

  it('el surco solo admite cultivos', () => {
    const g = make();
    g.setTerrain({ row: 0, col: 0 }, 'surco');
    expect(g.terrain({ row: 0, col: 0 }).allowedTags).toEqual(['cultivo']);
  });

  it('ocupantes: poner, leer y quitar', () => {
    const g = make();
    const id = makeEntityId(3, 0);
    const c = { row: 2, col: 2 };
    expect(g.occupant(c)).toBeNull();
    g.setOccupant(c, id);
    expect(g.occupant(c)).toBe(id);
    expect(g.occupant({ row: 2, col: 3 })).toBeNull();
    g.setOccupant(c, null);
    expect(g.occupant(c)).toBeNull();
  });

  it('vecinos 4: centro, borde y esquina, en orden fijo N,S,O,E', () => {
    const g = make();
    expect(g.neighbors({ row: 2, col: 4 })).toEqual([
      { row: 1, col: 4 }, { row: 3, col: 4 }, { row: 2, col: 3 }, { row: 2, col: 5 },
    ]);
    expect(g.neighbors({ row: 0, col: 0 })).toEqual([{ row: 1, col: 0 }, { row: 0, col: 1 }]);
    expect(g.neighbors({ row: 4, col: 8 })).toHaveLength(2);
  });

  it('vecinos 8: 8 en el centro, 3 en la esquina, todos dentro', () => {
    const g = make();
    expect(g.neighbors({ row: 2, col: 4 }, '8')).toHaveLength(8);
    expect(g.neighbors({ row: 0, col: 0 }, '8')).toHaveLength(3);
    for (const n of g.neighbors({ row: 0, col: 4 }, '8')) expect(g.inBounds(n)).toBe(true);
  });

  it('cellAtX hace floor y se limita a [0, cols-1]', () => {
    const g = make();
    expect(g.cellAtX(0)).toBe(0);
    expect(g.cellAtX(0.99)).toBe(0);
    expect(g.cellAtX(1)).toBe(1);
    expect(g.cellAtX(8.5)).toBe(8);
    expect(g.cellAtX(9)).toBe(8);
    expect(g.cellAtX(-3)).toBe(0);
  });

  it('cellEquals compara por valor', () => {
    expect(cellEquals({ row: 1, col: 2 }, { row: 1, col: 2 })).toBe(true);
    expect(cellEquals({ row: 1, col: 2 }, { row: 2, col: 1 })).toBe(false);
  });

  it('rechaza tamaños y terreno por defecto inválidos', () => {
    expect(() => new Grid(0, 9, TERRAINS, 'pasto')).toThrow();
    expect(() => new Grid(5, 9, TERRAINS, 'nada')).toThrow();
  });
});
