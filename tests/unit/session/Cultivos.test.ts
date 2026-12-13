import { describe, expect, it } from 'vitest';
import { createAnt } from '../../../src/game/ants/AntFactory';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';
import { allTextKeys } from '../../../src/presentation/i18n';

const content = loadContent(rawContent);
const PLANTS = ['planta_trigo', 'planta_cebada', 'planta_margarita', 'planta_maiz', 'planta_frijol'];
const newSession = (grains = 100_000): MatchSession => new MatchSession({ content, seed: 1, startGrains: grains });
const place = (s: MatchSession, defId: string, row: number, col: number): void => {
  s.enqueue({ type: 'place', defId, cell: { row, col } });
  s.step();
};
const run = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};

describe('cultivos (plantas que dan semillas)', () => {
  const defs = content.get(CONTENT.defenses);

  it('son 5 objetos con la etiqueta `cultivo`, provisionales y con sus textos', () => {
    const keys = new Set(allTextKeys());
    for (const id of PLANTS) {
      const d = defs.find((x) => x.id === id);
      expect(d?.tags, id).toContain('cultivo');
      expect(d?.provisional, id).toBe(true);
      expect(keys.has(`defense.${id}.name`) && keys.has(`defense.${id}.description`), id).toBe(true);
    }
  });

  it('el nivel 1 los ofrece en la barra, tras los 4 objetos canónicos', () => {
    const level = content.get(CONTENT.levels)[0];
    expect(level?.defenses.slice(0, 4)).toEqual(['molino_viento', 'fardo_paja', 'gallina', 'linea_tiza']);
    expect(level?.defenses.slice(4, 8)).toEqual(['planta_trigo', 'planta_cebada', 'planta_margarita', 'planta_maiz']);
  });

  it('el surco solo admite cultivos (cierra la pregunta Q3)', () => {
    const s = newSession();
    s.ctx.grid.setTerrain({ row: 2, col: 4 }, 'surco');
    expect(s.canPlace('fardo_paja', { row: 2, col: 4 })).toEqual({ ok: false, reason: 'needs_tag' });
    expect(s.canPlace('molino_viento', { row: 2, col: 4 })).toEqual({ ok: false, reason: 'needs_tag' });
    for (const id of PLANTS) expect(s.canPlace(id, { row: 2, col: 4 }), id).toEqual({ ok: true });
  });

  it('producen sus granos al ritmo de cada planta', () => {
    const rate = (id: string, sec: number): number => {
      const s = newSession(1000);
      place(s, id, 1, 1);
      const before = s.grains;
      run(s, sec);
      return s.grains - before;
    };
    expect(rate('planta_trigo', 10.05)).toBe(20); // 10 cada 5 s
    expect(rate('planta_cebada', 12.05)).toBe(30); // 15 cada 6 s
    expect(rate('planta_margarita', 16.05)).toBe(50); // 25 cada 8 s
    expect(rate('planta_maiz', 20.05)).toBe(100); // 50 cada 10 s
  });

  it('en surco rinden un 50 % más y fuera de él no', () => {
    const s = newSession(1000);
    s.ctx.grid.setTerrain({ row: 0, col: 2 }, 'surco');
    place(s, 'planta_trigo', 0, 2); // surco
    place(s, 'planta_trigo', 3, 2); // pasto
    const g0 = s.grains;
    let furrow = 0;
    let grass = 0;
    s.events.on('defense/produced', (e) => {
      const cell = s.ctx.world.get(e.id, 'cell');
      if (cell?.row === 0) furrow += e.amount;
      else grass += e.amount;
    });
    run(s, 10.05);
    expect(grass).toBe(20);
    expect(furrow).toBe(30);
    expect(s.grains - g0).toBe(50);
  });

  it('la cosecha (×2) también las acelera', () => {
    const s = new MatchSession({ content, seed: 1, startGrains: 1000, abilitiesReady: true });
    place(s, 'planta_trigo', 1, 1);
    s.enqueue({ type: 'castAbility', abilityId: 'cosecha' });
    s.step();
    const g0 = s.grains;
    run(s, 5.05);
    expect(s.grains - g0).toBe(20);
  });

  it('el frijol no está en el nivel 1 y dispara dos semillas por ráfaga', () => {
    expect(content.get(CONTENT.levels)[0]?.defenses).not.toContain('planta_frijol');
    const s = newSession();
    place(s, 'planta_frijol', 2, 1);
    const xs: number[] = [];
    s.events.on('projectile/spawned', (e) => xs.push(e.x));
    createAnt(s.ctx, 'obrera', 2, 6);
    run(s, 1.0);
    expect(xs.length).toBe(2);
    expect(xs[0]).toBeGreaterThan(xs[1] ?? 99);
  });

  it('el frijol dispara semillas por su carril y acaba con una obrera', () => {
    const s = newSession();
    place(s, 'planta_frijol', 2, 1);
    const shots: Array<{ defId: string; source: number | undefined }> = [];
    s.events.on('projectile/spawned', (e) => shots.push({ defId: e.defId, source: e.source as unknown as number | undefined }));
    const id = createAnt(s.ctx, 'obrera', 2, 6) as unknown as number;
    run(s, 40);
    expect((s.ctx.world.get(id as never, 'health')?.hp ?? 0) > 0).toBe(false);
    expect(shots.length).toBeGreaterThanOrEqual(6);
    expect(shots.every((x) => x.defId === 'semilla' && x.source !== undefined)).toBe(true);
  });

  it('una planta con vida bloquea y la muerden como a un muro', () => {
    const s = newSession();
    place(s, 'planta_maiz', 3, 3);
    const id = createAnt(s.ctx, 'obrera', 3, 5) as unknown as number;
    run(s, 12);
    const maiz = s.defenseSnapshot().find((d) => d.defId === 'planta_maiz');
    expect(maiz && maiz.hp < maiz.maxHp).toBe(true);
    expect((s.ctx.world.get(id as never, 'lanePos')?.x ?? 0) > 3).toBe(true);
  });
});
