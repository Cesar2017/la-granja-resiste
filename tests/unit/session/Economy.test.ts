import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const newSession = (startGrains?: number, seed = 1): MatchSession => new MatchSession({ content, seed, ...(startGrains !== undefined ? { startGrains } : {}) });
const at = (row: number, col: number): { row: number; col: number } => ({ row, col });
const place = (s: MatchSession, defId: string, row: number, col: number): void => s.enqueue({ type: 'place', defId, cell: at(row, col) });
const spawn = (s: MatchSession, lane: number): void => s.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: 'obrera', lane } });
const cast = (s: MatchSession, abilityId: string, target?: { lane?: number; cell?: { row: number; col: number }; to?: { row: number; col: number } }): void =>
  s.enqueue({ type: 'castAbility', abilityId, ...(target ? { target } : {}) });
const runSeconds = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};
const rejected = (s: MatchSession): string[] => {
  const out: string[] = [];
  s.events.on('ability/rejected', (e) => out.push(`${e.abilityId}:${e.reason}`));
  return out;
};
const antsSpeedMul = (s: MatchSession): number[] => s.ctx.world.query('ant', 'mover').map((id) => s.ctx.world.get(id, 'mover')?.speedMul ?? -1);

describe('economía: granos', () => {
  it('la partida empieza con los granos del balance', () => {
    expect(newSession().grains).toBe(content.get(CONTENT.balance).economy.startGrains);
  });

  it('colocar cuesta granos y sin saldo falla con no_funds sin colocar nada', () => {
    const s = newSession(60);
    const reasons: string[] = [];
    s.events.on('placement/rejected', (e) => reasons.push(e.reason));
    place(s, 'gallina', 0, 0); // 100 > 60
    place(s, 'fardo_paja', 1, 0); // 25
    place(s, 'fardo_paja', 2, 0); // 25 → quedan 10
    place(s, 'fardo_paja', 3, 0); // 25 > 10
    s.step();
    expect(reasons).toEqual(['no_funds', 'no_funds']);
    expect(s.grains).toBe(10);
    expect(s.defenseSnapshot()).toHaveLength(2);
    expect(s.canPlace('fardo_paja', at(4, 0))).toEqual({ ok: false, reason: 'no_funds' });
  });

  it('una colocación inválida por reglas no cobra', () => {
    const s = newSession(100);
    place(s, 'fardo_paja', 0, 0);
    place(s, 'fardo_paja', 0, 0); // ocupada
    s.step();
    expect(s.grains).toBe(75);
  });

  it('retirar no devuelve granos (Q6)', () => {
    const s = newSession(100);
    place(s, 'fardo_paja', 0, 0);
    s.step();
    s.enqueue({ type: 'remove', cell: at(0, 0) });
    s.step();
    expect(s.grains).toBe(75);
  });

  it('el molino produce 25 granos cada 8 s', () => {
    const s = newSession(100);
    place(s, 'molino_viento', 0, 0);
    s.step();
    const g0 = s.grains;
    runSeconds(s, 7.9);
    expect(s.grains).toBe(g0);
    runSeconds(s, 0.3);
    expect(s.grains).toBe(g0 + 25);
    runSeconds(s, 8);
    expect(s.grains).toBe(g0 + 50);
  });

  it('la producción no depende de los FPS (acumulador fijo)', () => {
    const run = (frame: number): number => {
      const s = newSession(100);
      place(s, 'molino_viento', 0, 0);
      while (s.tick < 2400) s.advance(frame); // 40 s exactos de simulación
      return s.grains;
    };
    expect(run(1 / 30)).toBe(run(1 / 144));
    expect(run(1 / 60)).toBe(run(1 / 240));
  });

  it('una miga recogida da 5 granos y desaparece; no se recoge dos veces', () => {
    const s = newSession(0);
    place(s, 'gallina', 0, 3);
    // sin saldo no se puede colocar: usa saldo y luego gástalo
    expect(s.defenseSnapshot()).toHaveLength(0);
    const s2 = newSession(100);
    place(s2, 'gallina', 0, 3);
    spawn(s2, 0);
    for (let i = 0; i < 60 * 60 && s2.ctx.world.query('pickup').length === 0; i++) s2.step();
    const crumb = s2.ctx.world.query('pickup')[0];
    expect(crumb).toBeDefined();
    if (crumb === undefined) return;
    const before = s2.grains;
    s2.enqueue({ type: 'collectPickup', id: crumb });
    s2.enqueue({ type: 'collectPickup', id: crumb });
    s2.step();
    expect(s2.grains).toBe(before + 5);
    expect(s2.ctx.world.query('pickup')).toHaveLength(0);
  });
});

describe('poderes', () => {
  it('empiezan con la mitad de la espera cumplida y las recargas son exactas', () => {
    const s = newSession();
    const state = (id: string) => s.abilitySnapshot().find((a) => a.id === id);
    expect(state('lluvia')?.remaining).toBeCloseTo(30);
    const bad = rejected(s);
    cast(s, 'lluvia');
    s.step();
    expect(bad).toEqual(['lluvia:cooldown']);
    runSeconds(s, 30);
    cast(s, 'lluvia');
    s.step();
    expect(bad).toHaveLength(1);
    expect(state('lluvia')?.remaining).toBeCloseTo(60, 1);
    runSeconds(s, 59.9);
    expect(state('lluvia')?.remaining).toBeGreaterThan(0);
    runSeconds(s, 0.2);
    expect(state('lluvia')?.remaining).toBe(0);
  });

  it('la lluvia ralentiza un 50 % durante 8 s, también a las que aparecen, y marca «wet»', () => {
    const s = newSession();
    runSeconds(s, 30);
    spawn(s, 1);
    s.step();
    cast(s, 'lluvia');
    s.step();
    spawn(s, 2); // aparece durante la lluvia
    runSeconds(s, 0.5);
    expect(antsSpeedMul(s)).toEqual([0.5, 0.5]);
    expect(s.ctx.flags.has('wet')).toBe(true);
    runSeconds(s, 8);
    expect(antsSpeedMul(s)).toEqual([1, 1]);
    expect(s.ctx.flags.has('wet')).toBe(false);
  });

  it('el gallo aturde 2 s', () => {
    const s = newSession();
    runSeconds(s, 23);
    spawn(s, 0);
    s.step();
    cast(s, 'gallo_amanecer');
    runSeconds(s, 0.5);
    expect(antsSpeedMul(s)).toEqual([0]);
    runSeconds(s, 2);
    expect(antsSpeedMul(s)).toEqual([1]);
  });

  it('el humo borra todos los rastros', () => {
    const s = newSession();
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 2, crossLanes: 2 } });
    s.step();
    expect(s.ctx.field.total()).toBeGreaterThan(0);
    runSeconds(s, 25);
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 3, crossLanes: 1 } });
    s.step();
    cast(s, 'humo_fogon');
    s.step();
    expect(s.ctx.field.total()).toBe(0);
  });

  it('la cosecha duplica la producción del molino durante 15 s', () => {
    const run = (withCosecha: boolean): number => {
      const s = newSession(100);
      place(s, 'molino_viento', 0, 0);
      runSeconds(s, 36);
      const g0 = s.grains;
      if (withCosecha) cast(s, 'cosecha');
      runSeconds(s, 15);
      const gained = s.grains - g0;
      expect(s.ctx.mods.producerMul).toBe(1);
      return gained;
    };
    const normal = run(false);
    expect(run(true)).toBeGreaterThanOrEqual(normal * 2 - 25);
    expect(run(true)).toBeGreaterThan(normal);
  });

  it('el perro pastor devuelve a la cola del nido a las hormigas del carril elegido, y solo a esas', () => {
    const s = newSession();
    runSeconds(s, 46);
    spawn(s, 1);
    spawn(s, 3);
    runSeconds(s, 12);
    const xs = (lane: number): number => s.snapshot().ants.find((a) => a.lane === lane)?.x ?? -1;
    expect(xs(1)).toBeLessThan(7);
    cast(s, 'perro_pastor', { lane: 1 });
    s.step();
    expect(xs(1)).toBeGreaterThanOrEqual(9 - 0.05);
    expect(xs(3)).toBeLessThan(7);
  });

  it('el perro pastor con un carril inválido se rechaza sin gastar la espera', () => {
    const s = newSession();
    runSeconds(s, 46);
    const bad = rejected(s);
    cast(s, 'perro_pastor', { lane: 9 });
    cast(s, 'perro_pastor');
    s.step();
    expect(bad).toEqual(['perro_pastor:invalid_target', 'perro_pastor:invalid_target']);
    expect(s.abilitySnapshot().find((a) => a.id === 'perro_pastor')?.remaining).toBe(0);
  });

  it('la mano de la abuela mueve el objeto conservando su salud, sin coste', () => {
    const s = newSession(100);
    place(s, 'fardo_paja', 2, 4);
    s.step();
    const old = s.defenseAt(at(2, 4));
    const hp = s.ctx.world.get((old?.id ?? 0) as never, 'health');
    if (hp) hp.hp = 123;
    runSeconds(s, 15);
    const g = s.grains;
    cast(s, 'mano_abuela', { cell: at(2, 4), to: at(0, 1) });
    s.step();
    expect(s.defenseAt(at(2, 4))).toBeNull();
    expect(s.defenseAt(at(0, 1))?.hp).toBe(123);
    expect(s.ctx.grid.occupant(at(2, 4))).toBeNull();
    expect(s.grains).toBe(g);
  });

  it('la mano de la abuela rechaza destinos ocupados o sin objeto de origen', () => {
    const s = newSession(200);
    place(s, 'fardo_paja', 2, 4);
    place(s, 'fardo_paja', 0, 1);
    runSeconds(s, 15);
    const bad = rejected(s);
    cast(s, 'mano_abuela', { cell: at(2, 4), to: at(0, 1) });
    cast(s, 'mano_abuela', { cell: at(4, 4), to: at(3, 3) });
    s.step();
    expect(bad).toEqual(['mano_abuela:invalid_target', 'mano_abuela:invalid_target']);
    expect(s.defenseAt(at(2, 4))).not.toBeNull();
  });
});

describe('economía y poderes: determinismo', () => {
  it('misma semilla y mismos comandos → mismo hash', () => {
    const run = (): string => {
      const s = newSession(300, 5);
      place(s, 'molino_viento', 0, 0);
      place(s, 'gallina', 2, 3);
      spawn(s, 2);
      runSeconds(s, 32);
      cast(s, 'lluvia');
      cast(s, 'cosecha');
      runSeconds(s, 20);
      return s.hash();
    };
    expect(run()).toBe(run());
  });
});

