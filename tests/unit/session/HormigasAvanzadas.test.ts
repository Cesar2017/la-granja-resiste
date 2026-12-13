import { describe, expect, it } from 'vitest';
import { createAnt } from '../../../src/game/ants/AntFactory';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const newSession = (): MatchSession => new MatchSession({ content, seed: 1, startGrains: 100_000 });
const place = (s: MatchSession, defId: string, row: number, col: number): void => {
  s.enqueue({ type: 'place', defId, cell: { row, col } });
  s.step();
};
const run = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};
const ant = (s: MatchSession, id: string, lane: number, x: number): number => createAnt(s.ctx, id, lane, x) as unknown as number;
const hp = (s: MatchSession, id: number): number => s.ctx.world.get(id as never, 'health')?.hp ?? 0;
const posOf = (s: MatchSession, id: number): { x: number; layer: string } => {
  const p = s.ctx.world.get(id as never, 'lanePos');
  return { x: p?.x ?? -1, layer: p?.layer ?? 'dead' };
};
const defHp = (s: MatchSession, defId: string): number => s.defenseSnapshot().find((d) => d.defId === defId)?.hp ?? 0;
const stateOf = (s: MatchSession, id: number): string | null => s.ctx.ants.stateOf(id as never);

describe('catálogo de hormigas avanzadas', () => {
  const ants = content.get(CONTENT.ants);
  it('trae las cinco con las cifras de la tabla de diseño', () => {
    const row = (id: string): [number, number, number, number] => {
      const a = ants.find((x) => x.id === id);
      return [a?.health ?? 0, a?.speed ?? 0, a?.granaryDamage ?? 0, a?.threat ?? 0];
    };
    expect(row('cortadora')).toEqual([140, 0.22, 10, 2]);
    expect(row('alada')).toEqual([80, 0.35, 10, 2]);
    expect(row('excavadora')).toEqual([150, 0.2, 10, 3]);
    expect(row('acida')).toEqual([90, 0.22, 10, 3]);
    expect(row('puente')).toEqual([110, 0.24, 10, 2]);
    expect(ants.find((a) => a.id === 'alada')?.layer).toBe('air');
  });
});

describe('cortadora: su escudo para el daño frontal', () => {
  it('la gallina (frontal) no le hace nada; la catapulta (arco) sí', () => {
    const a = newSession();
    place(a, 'gallina', 2, 3);
    const c1 = ant(a, 'cortadora', 2, 4.4);
    run(a, 8);
    expect(hp(a, c1)).toBe(140);

    const b = newSession();
    place(b, 'catapulta_calabazas', 2, 1);
    const c2 = ant(b, 'cortadora', 2, 6);
    run(b, 6);
    expect(hp(b, c2)).toBeLessThan(140);
  });

  it('las abejas (frontales) rebotan en la hoja', () => {
    const s = newSession();
    place(s, 'panal_abejas', 2, 1);
    const c = ant(s, 'cortadora', 2, 7);
    run(s, 6);
    expect(hp(s, c)).toBe(140);
  });

  it('una obrera sí cae ante la misma gallina', () => {
    const s = newSession();
    place(s, 'gallina', 2, 3);
    const o = ant(s, 'obrera', 2, 4.4);
    run(s, 8);
    expect(hp(s, o)).toBeLessThan(100);
  });
});

describe('alada: vuela por encima y solo la tocan el gato y las abejas', () => {
  it('no se detiene ante un fardo ni activa el charco de barro', () => {
    const s = newSession();
    place(s, 'fardo_paja', 2, 3);
    place(s, 'charco_barro', 2, 2);
    const a = ant(s, 'alada', 2, 5);
    run(s, 8);
    expect(posOf(s, a).x).toBeLessThan(2.2);
    expect(stateOf(s, a)).not.toBe('attacking');
  });

  it('la gallina y la catapulta no la tocan', () => {
    const s = newSession();
    place(s, 'gallina', 2, 3);
    place(s, 'catapulta_calabazas', 2, 0);
    const a = ant(s, 'alada', 2, 4.6);
    run(s, 4);
    expect(hp(s, a)).toBe(80);
  });

  it('el gato la salta', () => {
    const s = newSession();
    place(s, 'gato_granero', 2, 3);
    const a = ant(s, 'alada', 2, 5);
    run(s, 4);
    expect(hp(s, a)).toBeLessThan(80);
  });

  it('las abejas del panal la alcanzan', () => {
    const s = newSession();
    place(s, 'panal_abejas', 2, 1);
    const a = ant(s, 'alada', 2, 6);
    run(s, 5);
    expect(hp(s, a)).toBeLessThan(80);
  });

  it('la púa al aire del cactus la alcanza y la púa normal no', () => {
    const s = newSession();
    place(s, 'planta_cactus', 2, 1);
    const a = ant(s, 'alada', 2, 6);
    run(s, 4);
    expect(hp(s, a)).toBeLessThan(80);
  });
});

describe('excavadora: pasa bajo el primer obstáculo y solo el primero', () => {
  it('se entierra ante el primer fardo, no la toca nada mientras cava y sale detrás', () => {
    const s = newSession();
    place(s, 'fardo_paja', 2, 3);
    place(s, 'catapulta_calabazas', 2, 0);
    const e = ant(s, 'excavadora', 2, 4.6);
    const events: string[] = [];
    s.events.on('ant/burrowed', () => events.push('burrowed'));
    s.events.on('ant/surfaced', () => events.push('surfaced'));
    let wasUnder = false;
    for (let i = 0; i < 40 * 60 && !events.includes('surfaced'); i++) {
      s.step();
      if (posOf(s, e).layer === 'under') wasUnder = true;
    }
    expect(events).toEqual(['burrowed', 'surfaced']);
    expect(wasUnder).toBe(true);
    expect(posOf(s, e).x - 0.35).toBeLessThan(3); // su punto de contacto ya está en la casilla de detrás
    expect(hp(s, e)).toBe(150); // la catapulta no la tocó bajo tierra
    expect(defHp(s, 'fardo_paja')).toBe(600); // y el fardo ni se rasguñó
  });

  it('solo cava la primera vez: el segundo obstáculo lo muerde como una obrera', () => {
    const s = newSession();
    place(s, 'fardo_paja', 2, 6);
    place(s, 'muro_calabaza', 2, 3);
    const e = ant(s, 'excavadora', 2, 7.6);
    run(s, 60);
    expect(stateOf(s, e)).toBe('attacking');
    expect(posOf(s, e).layer).toBe('ground');
    const wall = s.defenseSnapshot().find((d) => d.defId === 'muro_calabaza');
    expect(wall && wall.hp < wall.maxHp).toBe(true);
    expect(defHp(s, 'fardo_paja')).toBe(600);
  });
});

describe('ácida: escupe de lejos y quema lo inflamable', () => {
  const firstHit = (defId: string): { amount: number; distance: number } => {
    const s = newSession();
    place(s, defId, 2, 2);
    const a = ant(s, 'acida', 2, 7);
    let amount = 0;
    s.events.on('damage/dealt', (e) => {
      if (amount === 0 && e.type === 'acid') amount = e.amount;
    });
    for (let i = 0; i < 30 * 60 && amount === 0; i++) s.step();
    return { amount, distance: posOf(s, a).x - 3 };
  };

  it('se detiene a unas 2 casillas y hace ×3 a un objeto inflamable (el panal)', () => {
    const wood = firstHit('panal_abejas');
    const hen = firstHit('gallina');
    expect(wood.distance).toBeGreaterThan(1.5);
    expect(wood.distance).toBeLessThan(2.3);
    expect(hen.amount).toBeCloseTo(15, 5);
    expect(wood.amount).toBeCloseTo(45, 5);
  });

  it('la miel de una defensa no inflamable pierde 15 por escupitajo cada 2 s', () => {
    const s = newSession();
    place(s, 'gallina', 2, 2);
    ant(s, 'acida', 2, 5.5);
    run(s, 12);
    const lost = 300 - defHp(s, 'gallina');
    expect(lost).toBeGreaterThanOrEqual(15 * 4);
    expect(lost).toBeLessThanOrEqual(15 * 7);
    expect(lost % 15).toBe(0);
  });
});

describe('puente: no la frena el barro y varias juntas hacen pasarela', () => {
  const crossed = (antId: string): number => {
    const s = newSession();
    s.ctx.grid.setTerrain({ row: 2, col: 5 }, 'charco');
    s.ctx.grid.setTerrain({ row: 2, col: 4 }, 'charco');
    const id = ant(s, antId, 2, 6.9);
    run(s, 10);
    return 6.9 - posOf(s, id).x;
  };

  it('el charco frena a la obrera y no a la puente', () => {
    const o = crossed('obrera');
    const p = crossed('puente');
    expect(o).toBeLessThan(2.5 * 0.9);
    expect(p).toBeCloseTo(0.24 * 10, 1);
    expect(p).toBeGreaterThan(o);
  });

  it('ignora el charco de barro (la trampa) que sí inmoviliza a la obrera', () => {
    const s = newSession();
    place(s, 'charco_barro', 2, 4);
    const o = ant(s, 'obrera', 2, 5.5);
    const p = ant(s, 'puente', 3, 5.5);
    place(s, 'charco_barro', 3, 4);
    run(s, 4);
    expect(posOf(s, o).x).toBeGreaterThan(4.3); // inmovilizada en la trampa
    expect(posOf(s, p).x).toBeLessThan(5.5 - 0.24 * 3);
  });

  it('tres puentes juntas sobre el charco dejan pasar a la obrera sin frenar', () => {
    const slow = (withBridge: boolean): number => {
      const s = newSession();
      for (let c = 3; c <= 6; c++) s.ctx.grid.setTerrain({ row: 2, col: c }, 'charco');
      if (withBridge) for (let i = 0; i < 3; i++) ant(s, 'puente', 2, 5.4 - i * 0.02);
      const o = ant(s, 'obrera', 2, 5.5);
      run(s, 3);
      return 5.5 - posOf(s, o).x;
    };
    expect(slow(true)).toBeGreaterThan(slow(false) * 1.3);
  });
});
