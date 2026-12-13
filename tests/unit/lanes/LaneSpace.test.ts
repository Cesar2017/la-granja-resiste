import { beforeEach, describe, expect, it } from 'vitest';
import { LaneSpace } from '../../../src/engine/lanes';
import { World, type EntityId, type Layer } from '../../../src/engine/world';

let world: World;
let lanes: LaneSpace;

function spawn(lane: number, x: number, layer: Layer = 'ground'): EntityId {
  const id = world.create();
  world.add(id, 'lanePos', { lane, x, layer });
  return id;
}

beforeEach(() => {
  world = new World();
  lanes = new LaneSpace(5);
});

describe('LaneSpace', () => {
  it('inLane devuelve las entidades del carril ordenadas por x', () => {
    const a = spawn(2, 6);
    const b = spawn(2, 2.5);
    const c = spawn(2, 4);
    spawn(1, 3);
    lanes.rebuild(world);
    expect(lanes.inLane(2)).toEqual([b, c, a]);
    expect(lanes.inLane(0)).toEqual([]);
  });

  it('el desempate por x igual es por id: orden estable entre ejecuciones', () => {
    const a = spawn(1, 3);
    const b = spawn(1, 3);
    lanes.rebuild(world);
    expect(lanes.inLane(1)).toEqual([a, b]);
  });

  it('filtra por capa y sin capa devuelve todas', () => {
    const g = spawn(0, 5, 'ground');
    const air = spawn(0, 4, 'air');
    lanes.rebuild(world);
    expect(lanes.inLane(0, 'ground')).toEqual([g]);
    expect(lanes.inLane(0, 'air')).toEqual([air]);
    expect(lanes.inLane(0, 'under')).toEqual([]);
    expect(lanes.inLane(0)).toEqual([air, g]);
  });

  it('rebuild refleja los movimientos y las entidades destruidas', () => {
    const a = spawn(0, 5);
    lanes.rebuild(world);
    const pos = world.get(a, 'lanePos');
    if (!pos) throw new Error('sin lanePos');
    pos.lane = 3;
    lanes.rebuild(world);
    expect(lanes.inLane(0)).toEqual([]);
    expect(lanes.inLane(3)).toEqual([a]);
    world.destroy(a);
    world.flushDestroyed();
    lanes.rebuild(world);
    expect(lanes.inLane(3)).toEqual([]);
  });

  it('ignora entidades con un carril fuera de rango', () => {
    spawn(7, 1);
    spawn(-1, 1);
    lanes.rebuild(world);
    for (let l = 0; l < 5; l++) expect(lanes.inLane(l)).toEqual([]);
  });

  it('firstAhead hacia el granero (dir −1) devuelve la más cercana con x menor, estricta', () => {
    const near = spawn(2, 4);
    spawn(2, 1);
    spawn(2, 7);
    lanes.rebuild(world);
    expect(lanes.firstAhead(2, 5, -1)).toBe(near);
    expect(lanes.firstAhead(2, 4, -1)).not.toBe(near); // estricta: no se encuentra a sí misma
  });

  it('firstAhead hacia el nido (dir +1) y con filtro', () => {
    const a = spawn(2, 4);
    const b = spawn(2, 6);
    lanes.rebuild(world);
    expect(lanes.firstAhead(2, 3, 1)).toBe(a);
    expect(lanes.firstAhead(2, 3, 1, (id) => id === b)).toBe(b);
    expect(lanes.firstAhead(2, 6, 1)).toBeNull();
  });

  it('inRange es inclusivo y acepta los extremos en cualquier orden', () => {
    const a = spawn(1, 2);
    const b = spawn(1, 3);
    spawn(1, 4.01);
    lanes.rebuild(world);
    expect(lanes.inRange(1, 2, 4)).toEqual([a, b]);
    expect(lanes.inRange(1, 4, 2)).toEqual([a, b]);
    expect(lanes.inRange(1, 2, 4, (id) => id === b)).toEqual([b]);
  });

  it('inArea cubre ±radio carriles y ±radio en x (aspersor 3×3) sin salir del tablero', () => {
    const inside = [spawn(0, 1.2), spawn(1, 2), spawn(2, 0.5)];
    spawn(3, 1); // fuera por carril
    spawn(1, 3.5); // fuera por x
    lanes.rebuild(world);
    expect(lanes.inArea(1, 1.5, 1).sort()).toEqual([...inside].sort());
    expect(lanes.inArea(0, 1, 1).length).toBeGreaterThan(0); // el borde superior no falla
  });

  it('canEnterLane valida el índice', () => {
    expect(lanes.canEnterLane(0, 0)).toBe(true);
    expect(lanes.canEnterLane(4, 3)).toBe(true);
    expect(lanes.canEnterLane(5, 3)).toBe(false);
    expect(lanes.canEnterLane(-1, 3)).toBe(false);
    expect(lanes.canEnterLane(1.5, 3)).toBe(false);
  });

  it('consultar un carril inexistente devuelve vacío en lugar de fallar', () => {
    lanes.rebuild(world);
    expect(lanes.inLane(9)).toEqual([]);
    expect(lanes.firstAhead(9, 1, -1)).toBeNull();
  });
});
