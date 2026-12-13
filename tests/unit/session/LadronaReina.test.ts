import { describe, expect, it } from 'vitest';
import { createAnt } from '../../../src/game/ants/AntFactory';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const newSession = (grains = 100): MatchSession => new MatchSession({ content, seed: 3, startGrains: grains });
const place = (s: MatchSession, defId: string, row: number, col: number): void => {
  s.enqueue({ type: 'place', defId, cell: { row, col } });
  s.step();
};
const run = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};
const ant = (s: MatchSession, id: string, lane: number, x: number): number => createAnt(s.ctx, id, lane, x) as unknown as number;
const lanePos = (s: MatchSession, id: number): { lane: number; x: number } => {
  const p = s.ctx.world.get(id as never, 'lanePos');
  return { lane: p?.lane ?? -1, x: p?.x ?? -1 };
};
const defHp = (s: MatchSession, defId: string): number => s.defenseSnapshot().find((d) => d.defId === defId)?.hp ?? 0;

describe('catálogo: ladrona y reina', () => {
  const ants = content.get(CONTENT.ants);
  it('traen las cifras de la tabla de diseño', () => {
    const l = ants.find((a) => a.id === 'ladrona');
    const q = ants.find((a) => a.id === 'reina');
    expect([l?.health, l?.speed, l?.granaryDamage, l?.threat, l?.navigation]).toEqual([90, 0.45, 0, 3, 'seek_target']);
    expect([q?.health, q?.speed, q?.bite?.damage, q?.bite?.cooldown, q?.granaryDamage, q?.threat]).toEqual([3000, 0.08, 40, 1.5, 100, 40]);
    expect(q?.immunities).toContain('stun');
  });
});

describe('ladrona', () => {
  const stoleAt = (s: MatchSession): { lane: number; x: number; amount: number }[] => {
    const out: { lane: number; x: number; amount: number }[] = [];
    s.events.on('ant/stole', (e) => {
      const p = lanePos(s, e.id as unknown as number);
      out.push({ lane: p.lane, x: p.x, amount: e.amount });
    });
    return out;
  };

  it('va al molino de otro carril, le roba 25 granos y el molino sigue en pie', () => {
    const s = newSession(200);
    place(s, 'molino_viento', 3, 3);
    const thefts = stoleAt(s);
    ant(s, 'ladrona', 0, 8.5);
    run(s, 25);
    expect(thefts).toHaveLength(1);
    expect(thefts[0]?.amount).toBe(25);
    expect(thefts[0]?.lane).toBe(3);
    expect(defHp(s, 'molino_viento')).toBe(300); // no ataca
  });

  it('elige el molino más cercano', () => {
    const s = newSession(200);
    place(s, 'molino_viento', 0, 6);
    place(s, 'molino_viento', 4, 1);
    const thefts = stoleAt(s);
    ant(s, 'ladrona', 1, 8.5);
    run(s, 12);
    expect(thefts[0]?.lane).toBe(0);
    expect(thefts[0]?.x).toBeGreaterThan(6);
  });

  it('rodea los muros: llega al molino sin morder el fardo que le cierra el carril', () => {
    const s = newSession(200);
    place(s, 'molino_viento', 2, 1);
    place(s, 'fardo_paja', 2, 4);
    const thefts = stoleAt(s);
    ant(s, 'ladrona', 2, 8.5);
    run(s, 25);
    expect(thefts).toHaveLength(1);
    expect(defHp(s, 'fardo_paja')).toBe(600);
  });

  it('recalcula si su molino desaparece', () => {
    const s = newSession(200);
    place(s, 'molino_viento', 0, 3);
    place(s, 'molino_viento', 4, 1);
    const thefts = stoleAt(s);
    ant(s, 'ladrona', 0, 8.5);
    run(s, 3);
    s.enqueue({ type: 'remove', cell: { row: 0, col: 3 } });
    run(s, 30);
    expect(thefts).toHaveLength(1);
    expect(thefts[0]?.lane).toBe(4);
  });

  it('huye hacia el nido con el botín y desaparece; la cartera no lo recupera', () => {
    const s = newSession(200);
    place(s, 'molino_viento', 2, 3);
    const escaped: number[] = [];
    s.events.on('ant/escaped', (e) => escaped.push(e.carrying));
    ant(s, 'ladrona', 2, 8.5);
    run(s, 40);
    expect(escaped).toEqual([25]);
    expect(s.ctx.world.query('ant')).toHaveLength(0);
  });

  it('si muere con el botín, lo suelta como migas (25 granos = 5 migas) además de la suya', () => {
    const s = newSession(200);
    place(s, 'molino_viento', 2, 3);
    const crumbs: number[] = [];
    s.events.on('crumb/dropped', (e) => crumbs.push(e.value));
    const id = ant(s, 'ladrona', 2, 8.5);
    for (let i = 0; i < 60 * 40 && s.ctx.antMemory.get(id as never)?.carrying !== 25; i++) s.step();
    expect(s.ctx.antMemory.get(id as never)?.carrying).toBe(25);
    s.ctx.damage.enqueue({ source: 'env', target: id as never, amount: 999, type: 'pure', delivery: 'global', canHitAir: true, canHitUnder: true });
    run(s, 0.1);
    expect(crumbs.length).toBe(1 + 5);
    expect(crumbs.reduce((a, b) => a + b, 0)).toBe(6 * 5);
  });

  it('con la cartera vacía no roba nada pero huye igual', () => {
    const s = newSession(200);
    place(s, 'molino_viento', 2, 3);
    const thefts = stoleAt(s);
    ant(s, 'ladrona', 2, 8.5);
    for (let i = 0; i < 60 * 20 && thefts.length === 0; i++) {
      if (s.ctx.wallet.grains > 0) s.ctx.wallet.take(s.ctx.wallet.grains, 'test');
      s.step();
    }
    expect(thefts[0]?.amount).toBe(0);
  });
});

describe('reina', () => {
  it('reescribe los rastros cada 20 s exactos', () => {
    const s = newSession();
    const start = s.clock.tick;
    ant(s, 'reina', 2, 8.9);
    const ticks: number[] = [];
    s.events.on('queen/rewroteTrails', () => ticks.push(s.clock.tick));
    run(s, 61);
    expect(ticks).toHaveLength(3);
    const per = Math.round(20 / s.clock.fixedDt);
    const [t0 = 0, t1 = 0, t2 = 0] = ticks;
    expect(t1 - t0).toBe(per);
    expect(t2 - t1).toBe(per);
    expect(t0 - start).toBeGreaterThanOrEqual(per - 1);
    expect(t0 - start).toBeLessThanOrEqual(per + 2);
  });

  it('cada reescritura sustituye el rastro anterior (solo queda uno)', () => {
    const s = newSession();
    ant(s, 'reina', 2, 8.9);
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 0, crossLanes: 2 } });
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 4, crossLanes: 2 } });
    s.step();
    const before = s.ctx.field.total();
    run(s, 20.2);
    const after = s.ctx.field.total();
    expect(before).toBeGreaterThan(s.ctx.grid.cols * 1.5);
    expect(after).toBeLessThan(s.ctx.grid.cols * 1.1);
  });

  it('pone 2 obreras en su carril cada 12 s', () => {
    const s = newSession();
    ant(s, 'reina', 2, 8.9);
    const laid: { lane: number; count: number }[] = [];
    s.events.on('queen/laidEggs', (e) => laid.push({ lane: e.lane, count: e.count }));
    run(s, 12.5);
    expect(laid).toEqual([{ lane: 2, count: 2 }]);
    expect(s.ctx.world.query('ant')).toHaveLength(3);
    run(s, 12);
    expect(laid).toHaveLength(2);
  });

  it('es inmune al aturdimiento y el ventilador no la empuja', () => {
    const s = newSession();
    place(s, 'ventilador_establo', 2, 0);
    const q = ant(s, 'reina', 2, 8.9);
    expect(s.ctx.status.apply(s.ctx.world, q as never, { id: 'stun', duration: 3 })).toBe('immune');
    run(s, 12);
    expect(lanePos(s, q).x).toBeGreaterThan(8.9 - 0.08 * 12 - 0.1);
  });
});
