import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../../src/engine/world';
import { ProjectileSim, type ProjectileHooks, type ProjectileShape, type ProjectileState } from '../../../src/engine/projectiles';

const LINEAR: ProjectileShape = { id: 'semilla', trajectory: 'linear', speed: 5, pierce: 0, maxLifetime: 5, arcHeight: 0 };
const ARC: ProjectileShape = { id: 'calabaza', trajectory: 'parabolic', speed: 3, pierce: 0, maxLifetime: 6, arcHeight: 1.5 };
const HOMING: ProjectileShape = { id: 'abeja', trajectory: 'lane_homing', speed: 4, pierce: 0, maxLifetime: 6, arcHeight: 0 };

const eid = (n: number | null): EntityId | null => n as unknown as EntityId | null;

interface Log { impacts: Array<{ id: number; target: number | null; x: number }>; expired: number[] }

/** Mundo de mentira: objetivos en `targets` (id → x) y un muro opcional que solo bloquea lo que va en línea recta. */
function world(targets: Map<number, number>): { hooks: ProjectileHooks; log: Log } {
  const log: Log = { impacts: [], expired: [] };
  const hooks: ProjectileHooks = {
    hitBetween(p, from, to) {
      const lo = Math.min(from, to), hi = Math.max(from, to);
      let best: number | null = null;
      for (const [id, x] of targets) {
        if (x < lo || x > hi || p.hitIds.includes(id)) continue;
        if (best === null || (p.dir === 1 ? x < (targets.get(best) ?? Infinity) : x > (targets.get(best) ?? -Infinity))) best = id;
      }
      return eid(best);
    },
    positionOf: (id) => (targets.has(id as unknown as number) ? { lane: 0, x: targets.get(id as unknown as number) ?? 0 } : null),
    retarget: () => null,
    impact: (p: ProjectileState, target) => log.impacts.push({ id: p.id, target: target as unknown as number | null, x: p.x }),
    expire: (p) => log.expired.push(p.id),
  };
  return { hooks, log };
}

const run = (sim: ProjectileSim, hooks: ProjectileHooks, seconds: number, dt = 1 / 60): void => {
  for (let i = 0; i < Math.round(seconds / dt); i++) sim.update(dt, hooks);
};

describe('ProjectileSim', () => {
  it('lineal: impacta al primer objetivo del carril y desaparece', () => {
    const sim = new ProjectileSim();
    const { hooks, log } = world(new Map([[1, 6], [2, 8]]));
    sim.spawn(LINEAR, { lane: 0, x: 3, dir: 1 });
    run(sim, hooks, 2);
    expect(log.impacts.map((i) => i.target)).toEqual([1]);
    expect(sim.active).toHaveLength(0);
  });

  it('lineal con pierce atraviesa varios objetivos', () => {
    const sim = new ProjectileSim();
    const { hooks, log } = world(new Map([[1, 5], [2, 7]]));
    sim.spawn({ ...LINEAR, pierce: 1 }, { lane: 0, x: 3, dir: 1 });
    run(sim, hooks, 2);
    expect(log.impacts.map((i) => i.target)).toEqual([1, 2]);
  });

  it('parabólico: vuela sin colisionar (pasa sobre un muro) y aterriza en toX', () => {
    const sim = new ProjectileSim();
    const { hooks, log } = world(new Map([[1, 5]])); // algo en medio del camino
    sim.spawn(ARC, { lane: 0, x: 3, dir: 1, toX: 7 });
    run(sim, hooks, 3);
    expect(log.impacts).toHaveLength(1);
    expect(log.impacts[0]?.target).toBeNull();
    expect(log.impacts[0]?.x).toBeCloseTo(7);
  });

  it('parabólico: la simulación solo conoce u ∈ [0,1]', () => {
    const sim = new ProjectileSim();
    const { hooks } = world(new Map());
    const p = sim.spawn(ARC, { lane: 0, x: 3, dir: 1, toX: 6 });
    run(sim, hooks, 0.5);
    expect(p.u).toBeGreaterThan(0);
    expect(p.u).toBeLessThan(1);
  });

  it('teledirigido: sigue al objetivo y, si muere sin relevo, desaparece', () => {
    const sim = new ProjectileSim();
    const targets = new Map([[1, 8]]);
    const { hooks, log } = world(targets);
    sim.spawn(HOMING, { lane: 0, x: 3, dir: 1, target: eid(1) });
    run(sim, hooks, 0.3);
    targets.delete(1);
    run(sim, hooks, 0.1);
    expect(log.expired).toHaveLength(1);
    expect(log.impacts).toHaveLength(0);
  });

  it('teledirigido: alcanza a un objetivo que se mueve', () => {
    const sim = new ProjectileSim();
    const targets = new Map([[1, 8]]);
    const { hooks, log } = world(targets);
    sim.spawn(HOMING, { lane: 0, x: 3, dir: 1, target: eid(1) });
    for (let i = 0; i < 600 && sim.active.length > 0; i++) {
      targets.set(1, (targets.get(1) ?? 0) - 0.25 / 60);
      sim.update(1 / 60, hooks);
    }
    expect(log.impacts.map((i) => i.target)).toEqual([1]);
  });

  it('caduca por maxLifetime', () => {
    const sim = new ProjectileSim();
    const { hooks, log } = world(new Map());
    sim.spawn({ ...LINEAR, speed: 0.01, maxLifetime: 1 }, { lane: 0, x: 3, dir: 1 });
    run(sim, hooks, 1.2);
    expect(log.expired).toHaveLength(1);
    expect(sim.active).toHaveLength(0);
  });

  it('pool sin fugas: crear y destruir 10 000 proyectiles no hace crecer el pool', () => {
    const sim = new ProjectileSim(() => 16);
    const { hooks } = world(new Map());
    for (let i = 0; i < 10_000; i++) {
      sim.spawn({ ...LINEAR, maxLifetime: 0.01 }, { lane: 0, x: 3, dir: 1 });
      sim.update(1 / 60, hooks);
    }
    expect(sim.active).toHaveLength(0);
    expect(sim.created).toBe(16);
  });

  it('100 proyectiles a la vez avanzan y se liberan todos', () => {
    const sim = new ProjectileSim(() => 128);
    const { hooks } = world(new Map());
    for (let i = 0; i < 100; i++) sim.spawn(LINEAR, { lane: i % 5, x: 1, dir: 1 });
    expect(sim.active).toHaveLength(100);
    run(sim, hooks, 3);
    expect(sim.active).toHaveLength(0);
    expect(sim.created).toBe(128);
  });
});
