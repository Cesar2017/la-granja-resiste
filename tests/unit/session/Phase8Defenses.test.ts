import { describe, expect, it } from 'vitest';
import { allTextKeys } from '../../../src/presentation/i18n';
import { createAnt } from '../../../src/game/ants/AntFactory';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const newSession = (seed = 1): MatchSession => new MatchSession({ content, seed, startGrains: 100_000 });
const place = (s: MatchSession, defId: string, row: number, col: number): void => {
  s.enqueue({ type: 'place', defId, cell: { row, col } });
  s.step();
};
const run = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};
const spawnAt = (s: MatchSession, antId: string, lane: number, x: number): number => createAnt(s.ctx, antId, lane, x) as unknown as number;
const xOf = (s: MatchSession, id: number): number | undefined => s.ctx.world.get(id as never, 'lanePos')?.x;
const alive = (s: MatchSession, id: number): boolean => (s.ctx.world.get(id as never, 'health')?.hp ?? 0) > 0;

describe('catálogo completo de objetos (Fase 8)', () => {
  const defs = content.get(CONTENT.defenses).filter((d) => !d.tags.includes('cultivo'));

  it('están los 12 objetos de la hoja de diseño con su coste canónico', () => {
    expect(defs).toHaveLength(12);
    const cost = Object.fromEntries(defs.map((d) => [d.id, d.cost]));
    expect(cost).toMatchObject({ molino_viento: 50, fardo_paja: 25, espantapajaros: 75, gallina: 100, panal_abejas: 125, aspersor: 100, charco_barro: 50, trampa_miel: 75, catapulta_calabazas: 175, linea_tiza: 40, gato_granero: 150, ventilador_establo: 125 });
  });

  it('todos tienen nombre y descripción en es.json', () => {
    const keys = new Set(allTextKeys());
    for (const d of defs) {
      expect(keys.has(`defense.${d.id}.name`), d.id).toBe(true);
      expect(keys.has(`defense.${d.id}.description`), d.id).toBe(true);
    }
  });

  it('todos se pueden colocar y la partida sigue funcionando con ellos', () => {
    const s = newSession();
    defs.forEach((d, i) => place(s, d.id, i % 5, 1 + Math.floor(i / 5)));
    expect(s.defenseSnapshot().length).toBeGreaterThanOrEqual(defs.filter((d) => d.health !== undefined).length);
    run(s, 5);
  });
});

describe('espantapájaros', () => {
  it('asusta a la obrera que lo muerde: retrocede una casilla, y vuelve a asustarla tras la recarga', () => {
    const s = newSession();
    place(s, 'espantapajaros', 2, 3);
    const id = spawnAt(s, 'obrera', 2, 4.4);
    const trace: number[] = [];
    for (let i = 0; i < 20 * 60; i++) {
      s.step();
      trace.push(xOf(s, id) ?? 0);
    }
    // Primer susto: salta de ≈4,35 a ≈5,35.
    const jumps = trace.flatMap((x, i) => (i > 0 && x - (trace[i - 1] ?? x) > 0.5 ? [i] : []));
    expect(jumps.length).toBeGreaterThanOrEqual(2);
    expect((trace[jumps[0] ?? 0] ?? 0) - (trace[(jumps[0] ?? 1) - 1] ?? 0)).toBeCloseTo(1, 1);
    // La recarga es de 6 s por hormiga: entre sustos pasan al menos 6 s.
    expect(((jumps[1] ?? 0) - (jumps[0] ?? 0)) / 60).toBeGreaterThanOrEqual(6);
  });

  it('solo asusta a las obreras: el soldado no retrocede', () => {
    const s = newSession();
    place(s, 'espantapajaros', 2, 3);
    const id = spawnAt(s, 'soldado', 2, 4.4);
    let maxJump = 0;
    let prev = xOf(s, id) ?? 0;
    for (let i = 0; i < 10 * 60; i++) {
      s.step();
      const x = xOf(s, id) ?? prev;
      maxJump = Math.max(maxJump, x - prev);
      prev = x;
    }
    expect(maxJump).toBeLessThan(0.1);
  });
});

describe('charco de barro', () => {
  it('atasca 3 s a cada hormiga una sola vez', () => {
    const s = newSession();
    place(s, 'charco_barro', 1, 4);
    const id = spawnAt(s, 'obrera', 1, 5.2);
    const xs: number[] = [];
    for (let i = 0; i < 12 * 60; i++) {
      s.step();
      xs.push(xOf(s, id) ?? 0);
    }
    const stuckTicks = xs.filter((x, i) => i > 0 && Math.abs(x - (xs[i - 1] ?? x)) < 1e-9).length;
    expect(stuckTicks / 60).toBeGreaterThan(2.7);
    expect(stuckTicks / 60).toBeLessThan(3.4);
    expect(xs[xs.length - 1]).toBeLessThan(4); // después sigue su camino
  });
});

describe('trampa de miel', () => {
  it('retiene a la primera hormiga hasta que otra la rescata; entonces se consume', () => {
    const s = newSession();
    place(s, 'trampa_miel', 3, 4);
    const first = spawnAt(s, 'obrera', 3, 5.2);
    run(s, 12);
    const stuckAt = xOf(s, first) ?? 0;
    run(s, 10);
    expect(xOf(s, first)).toBeCloseTo(stuckAt, 5); // lleva más de 20 s pegada
    expect(s.canPlace('trampa_miel', { row: 3, col: 4 }).ok).toBe(false); // la trampa sigue ahí
    const second = spawnAt(s, 'obrera', 3, 6);
    let freed = false;
    for (let i = 0; i < 30 * 60 && !freed; i++) {
      s.step();
      freed = (xOf(s, first) ?? stuckAt) < stuckAt - 0.2;
    }
    expect(freed).toBe(true);
    expect(s.canPlace('trampa_miel', { row: 3, col: 4 }).ok).toBe(true); // la trampa se consumió
    expect(alive(s, second)).toBe(true);
  });

  it('si la presa muere queda libre para la siguiente', () => {
    const s = newSession();
    place(s, 'trampa_miel', 0, 4);
    const first = spawnAt(s, 'obrera', 0, 5.2);
    run(s, 2);
    const hp = s.ctx.world.get(first as never, 'health');
    if (hp) hp.hp = 0;
    run(s, 1);
    const next = spawnAt(s, 'obrera', 0, 5.2);
    const x0 = xOf(s, next) ?? 0;
    run(s, 8);
    expect(xOf(s, next)).toBeGreaterThan(x0 - 1.2); // se quedó pegada cerca de la trampa
    expect(xOf(s, next)).toBeGreaterThan(3.9);
  });
});

describe('ventilador de establo', () => {
  it('empuja hacia atrás a todo su carril cada 10 s', () => {
    const s = newSession();
    place(s, 'ventilador_establo', 4, 0);
    const id = spawnAt(s, 'obrera', 4, 5);
    const other = spawnAt(s, 'obrera', 2, 5);
    const pushes: number[] = [];
    let prev = xOf(s, id) ?? 0;
    let otherPrev = xOf(s, other) ?? 0;
    let otherJump = 0;
    for (let i = 0; i < 31 * 60; i++) {
      s.step();
      const ox = xOf(s, other) ?? otherPrev;
      otherJump = Math.max(otherJump, ox - otherPrev); // otro carril: no se ve afectado
      otherPrev = ox;
      const x = xOf(s, id) ?? prev;
      if (x - prev > 1) pushes.push(s.ctx.rules.time || (i + 1) / 60);
      prev = x;
    }
    expect(pushes).toHaveLength(3);
    expect(otherJump).toBeLessThan(0.1);
  });
});

describe('aspersor, panal, catapulta y gato con los datos reales', () => {
  it('el aspersor frena a las hormigas del área y borra su rastro', () => {
    const s = newSession();
    place(s, 'aspersor', 2, 3);
    const id = spawnAt(s, 'obrera', 2, 4);
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 2, crossLanes: 0 } });
    run(s, 3);
    expect((s.ctx.world.get(id as never, 'mover')?.speedMul ?? 1)).toBeLessThan(0.7);
    expect(s.ctx.field.total()).toBeLessThan(9); // el trazo cubría 9 casillas y el 3×3 las borra
  });

  it('el panal acaba con una obrera de su carril y la catapulta con otra tras un muro', () => {
    const s = newSession();
    place(s, 'panal_abejas', 0, 1);
    place(s, 'catapulta_calabazas', 3, 0);
    place(s, 'fardo_paja', 3, 3);
    const a = spawnAt(s, 'obrera', 0, 6);
    const b = spawnAt(s, 'obrera', 3, 5);
    run(s, 40);
    expect(alive(s, a)).toBe(false);
    expect(alive(s, b)).toBe(false);
  });
});
