import { describe, expect, it } from 'vitest';
import { Grid } from '../../../src/engine/grid/Grid';
import { World } from '../../../src/engine/world';
import { checkPlacement } from '../../../src/engine/grid/PlacementRules';
import type { TerrainDef } from '../../../src/engine/grid/Grid';

const terrains: TerrainDef[] = [
  { id: 'pasto', buildable: true, walkable: true, visual: 'pasto' },
  { id: 'piedra', buildable: false, walkable: true, visual: 'piedra' },
  { id: 'surco', buildable: true, walkable: true, allowedTags: ['cultivo'], visual: 'surco' },
];

const someId = () => new World().create();

const makeGrid = (): Grid => {
  const g = new Grid(5, 9, terrains, 'pasto');
  g.setTerrain({ row: 1, col: 1 }, 'piedra');
  g.setTerrain({ row: 2, col: 2 }, 'surco');
  return g;
};

describe('checkPlacement', () => {
  it('acepta una casilla libre de pasto', () => {
    expect(checkPlacement(makeGrid(), { row: 0, col: 0 }, { tags: [] })).toEqual({ ok: true });
  });

  it('rechaza lo que está fuera de los límites', () => {
    const g = makeGrid();
    for (const cell of [{ row: -1, col: 0 }, { row: 0, col: 9 }, { row: 5, col: 0 }, { row: 0.5, col: 1 }]) {
      expect(checkPlacement(g, cell, { tags: [] }), JSON.stringify(cell)).toEqual({ ok: false, reason: 'out_of_bounds' });
    }
  });

  it('rechaza una casilla ocupada', () => {
    const g = makeGrid();
    g.setOccupant({ row: 3, col: 3 }, someId());
    expect(checkPlacement(g, { row: 3, col: 3 }, { tags: [] })).toEqual({ ok: false, reason: 'occupied' });
  });

  it('rechaza la piedra (no construible)', () => {
    expect(checkPlacement(makeGrid(), { row: 1, col: 1 }, { tags: [] })).toEqual({ ok: false, reason: 'terrain_forbidden' });
  });

  it('el surco solo admite objetos con la etiqueta que pide (cultivo)', () => {
    const g = makeGrid();
    expect(checkPlacement(g, { row: 2, col: 2 }, { tags: ['muro'] })).toEqual({ ok: false, reason: 'needs_tag' });
    expect(checkPlacement(g, { row: 2, col: 2 }, { tags: [] })).toEqual({ ok: false, reason: 'needs_tag' });
    expect(checkPlacement(g, { row: 2, col: 2 }, { tags: ['cultivo'] })).toEqual({ ok: true });
  });

  it('allowedTerrain restringe los terrenos válidos', () => {
    const g = makeGrid();
    expect(checkPlacement(g, { row: 0, col: 0 }, { tags: [], allowedTerrain: ['surco'] })).toEqual({ ok: false, reason: 'terrain_forbidden' });
    expect(checkPlacement(g, { row: 2, col: 2 }, { tags: ['cultivo'], allowedTerrain: ['surco'] })).toEqual({ ok: true });
  });

  it('el orden de los motivos es: límites, ocupación, terreno, etiqueta', () => {
    const g = makeGrid();
    g.setOccupant({ row: 1, col: 1 }, someId()); // piedra y ocupada
    expect(checkPlacement(g, { row: 1, col: 1 }, { tags: [] })).toEqual({ ok: false, reason: 'occupied' });
  });

  it('no modifica la cuadrícula', () => {
    const g = makeGrid();
    checkPlacement(g, { row: 0, col: 0 }, { tags: [] });
    expect(g.occupant({ row: 0, col: 0 })).toBeNull();
  });
});
