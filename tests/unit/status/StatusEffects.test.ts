import { describe, expect, it } from 'vitest';
import { StatusEffects, knockback, type StatusDef } from '../../../src/engine/status';
import { World, type EntityId } from '../../../src/engine/world';

const DEFS: StatusDef[] = [
  { id: 'slow', stacking: 'max', modifiers: { speedMul: 0.6 } },
  { id: 'stun', stacking: 'refresh', blocksActions: true },
  { id: 'root', stacking: 'refresh', modifiers: { speedMul: 0 } },
  { id: 'poison', stacking: 'stack_intensity', maxStacks: 3, tickEvery: 1, dot: { amount: 3, type: 'pure' } },
  { id: 'wet', stacking: 'extend' },
  { id: 'itch', stacking: 'independent' },
];

function ant(world: World, immune: string[] = []): EntityId {
  const id = world.create();
  world.add(id, 'status', { list: [], immune: new Set(immune) });
  world.add(id, 'lanePos', { lane: 0, x: 5, layer: 'ground' });
  world.add(id, 'mover', { speed: 1, speedMul: 1, dir: -1, laneVisual: 0, prevX: 5, prevLaneVisual: 0, changing: false, laneFrom: 0, laneTo: 0, changeStartX: 5 });
  return id;
}

const noDot = (): void => {};

describe('StatusEffects: acumulación', () => {
  it('slow es «max»: lluvia 50 % + aspersor 40 % = 50 %, no se suman', () => {
    const world = new World();
    const fx = new StatusEffects(DEFS);
    const a = ant(world);
    fx.apply(world, a, { id: 'slow', duration: 10, value: 0.5 }); // lluvia: va al 50 %
    fx.apply(world, a, { id: 'slow', duration: 2, value: 0.6 }); // aspersor: va al 60 %
    fx.update(world, 0.01, noDot);
    expect(world.get(a, 'mover')?.speedMul).toBeCloseTo(0.5);
  });

  it('al caducar la más fuerte manda la siguiente', () => {
    const world = new World();
    const fx = new StatusEffects(DEFS);
    const a = ant(world);
    fx.apply(world, a, { id: 'slow', duration: 1, value: 0.5 });
    fx.apply(world, a, { id: 'slow', duration: 5, value: 0.6 });
    fx.update(world, 1.5, noDot);
    expect(world.get(a, 'mover')?.speedMul).toBeCloseTo(0.6);
    fx.update(world, 5, noDot);
    expect(world.get(a, 'mover')?.speedMul).toBe(1);
  });

  it('stun es «refresh» y detiene movimiento y acciones', () => {
    const world = new World();
    const fx = new StatusEffects(DEFS);
    const a = ant(world);
    fx.apply(world, a, { id: 'stun', duration: 1 });
    fx.update(world, 0.6, noDot);
    fx.apply(world, a, { id: 'stun', duration: 1 });
    fx.update(world, 0.6, noDot);
    expect(fx.blocksActions(world, a)).toBe(true); // sin refresh habría caducado a 1 s
    expect(world.get(a, 'mover')?.speedMul).toBe(0);
    expect(world.get(a, 'status')?.list).toHaveLength(1);
  });

  it('root anula el movimiento pero no bloquea acciones (puede atacar)', () => {
    const world = new World();
    const fx = new StatusEffects(DEFS);
    const a = ant(world);
    fx.apply(world, a, { id: 'root', duration: 2 });
    fx.update(world, 0.1, noDot);
    expect(world.get(a, 'mover')?.speedMul).toBe(0);
    expect(fx.blocksActions(world, a)).toBe(false);
  });

  it('veneno acumula intensidad hasta maxStacks y hace daño periódico × stacks', () => {
    const world = new World();
    const fx = new StatusEffects(DEFS);
    const a = ant(world);
    for (let i = 0; i < 5; i++) fx.apply(world, a, { id: 'poison', duration: 5 });
    expect(world.get(a, 'status')?.list[0]?.stacks).toBe(3);
    const dots: number[] = [];
    fx.update(world, 2.05, (_t, amount) => dots.push(amount));
    expect(dots).toEqual([9, 9]);
  });

  it('extend suma duración e independent crea instancias separadas', () => {
    const world = new World();
    const fx = new StatusEffects(DEFS);
    const a = ant(world);
    fx.apply(world, a, { id: 'wet', duration: 2 });
    fx.apply(world, a, { id: 'wet', duration: 3 });
    fx.apply(world, a, { id: 'itch', duration: 1 });
    fx.apply(world, a, { id: 'itch', duration: 1 });
    const list = world.get(a, 'status')?.list ?? [];
    expect(list.find((s) => s.id === 'wet')?.remaining).toBe(5);
    expect(list.filter((s) => s.id === 'itch')).toHaveLength(2);
  });

  it('las inmunidades rechazan el estado; los desconocidos y los objetivos sin componente, también', () => {
    const world = new World();
    const fx = new StatusEffects(DEFS);
    const queen = ant(world, ['stun']);
    expect(fx.apply(world, queen, { id: 'stun', duration: 1 })).toBe('immune');
    expect(fx.apply(world, queen, { id: 'no_existe', duration: 1 })).toBe('unknown');
    expect(fx.apply(world, world.create(), { id: 'slow', duration: 1 })).toBe('no_target');
  });
});

describe('knockback', () => {
  it('empuja una cantidad de casillas y no sale del tablero', () => {
    const world = new World();
    const a = ant(world);
    knockback(world, a, 1.5, 9);
    expect(world.get(a, 'lanePos')?.x).toBe(6.5);
    knockback(world, a, 10, 9);
    expect(world.get(a, 'lanePos')?.x).toBe(9);
    knockback(world, a, -20, 9);
    expect(world.get(a, 'lanePos')?.x).toBe(0);
  });
});
