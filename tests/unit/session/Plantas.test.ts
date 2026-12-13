import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createAnt } from '../../../src/game/ants/AntFactory';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { defaultLoadout, resolveLoadout, sanitizeLoadout } from '../../../src/game/levels/loadout';
import { DEFAULT_SETTINGS, SettingsSchema } from '../../../src/game/settings';
import { MatchSession } from '../../../src/game/session';
import { allTextKeys } from '../../../src/presentation/i18n';

const content = loadContent(rawContent);
const DISTANCIA = ['planta_guisante', 'planta_bellota', 'planta_chile', 'planta_cereza', 'planta_flor_miel'];
const EN_EL_SITIO = ['planta_carnivora', 'planta_cactus', 'planta_tomate_bomba', 'planta_patata_mina', 'planta_diente_leon'];
const MUROS = ['muro_calabaza', 'muro_batata', 'muro_repollo', 'muro_yuca'];
const NUEVAS = [...DISTANCIA, ...EN_EL_SITIO, ...MUROS];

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
const status = (s: MatchSession, id: number, st: string): boolean => s.ctx.world.get(id as never, 'status')?.list.some((i) => i.id === st) ?? false;
const defHp = (s: MatchSession, defId: string): number => s.defenseSnapshot().find((d) => d.defId === defId)?.hp ?? 0;
const present = (s: MatchSession, defId: string): boolean => s.defenseSnapshot().some((d) => d.defId === defId);

describe('catálogo de plantas nuevas (distancia, en el sitio, muros)', () => {
  const defs = content.get(CONTENT.defenses);

  it('son 14, provisionales, con etiqueta `cultivo` (se pueden plantar en surco) y sus textos', () => {
    const keys = new Set(allTextKeys());
    expect(NUEVAS).toHaveLength(14);
    for (const id of NUEVAS) {
      const d = defs.find((o) => o.id === id);
      expect(d, id).toBeDefined();
      expect(d?.tags, id).toContain('cultivo');
      expect(d?.provisional, id).toBe(true);
      expect(keys.has(`defense.${id}.name`) && keys.has(`defense.${id}.description`), id).toBe(true);
    }
  });

  it('los muros llevan armadura y la vida y la armadura suben su resistencia real frente al fardo', () => {
    const fardo = defs.find((d) => d.id === 'fardo_paja');
    const efectiva = (id: string): number => {
      const d = defs.find((o) => o.id === id);
      return (d?.health ?? 0) / (10 * (1 - (d?.armor ?? 0))); // segundos de mordida de una obrera (armadura porcentual)
    };
    expect(fardo?.armor).toBe(0);
    for (const id of MUROS) {
      expect(defs.find((d) => d.id === id)?.armor ?? 0, id).toBeGreaterThan(0);
      expect(efectiva(id), id).toBeGreaterThan(efectiva('fardo_paja'));
    }
    // y se comen más despacio que cualquier planta que no es muro
    const slowestOther = Math.max(...defs.filter((d) => !MUROS.includes(d.id) && d.health !== undefined).map((d) => efectiva(d.id)));
    for (const id of MUROS) expect(efectiva(id), id).toBeGreaterThan(slowestOther * 0.9);
  });

  it('cada personaje tiene su desgaste en orden y sus estados existen', () => {
    const anim = content.get(CONTENT.animations);
    for (const id of NUEVAS) {
      const ch = anim.characters[`obj_${id}`];
      const states = anim.stateClips[id]?.stateClips ?? {};
      const belows = (ch?.wear ?? []).map((w) => w.below);
      expect([...belows].sort((a, b) => b - a), id).toEqual(belows);
      for (const w of ch?.wear ?? []) expect(w.state in states, `${id}:${w.state}`).toBe(true);
    }
    for (const id of MUROS) expect(anim.characters[`obj_${id}`]?.wear, id).toHaveLength(6);
  });

  it('los sprites de los proyectiles existen en su atlas', () => {
    const projectiles = content.get(CONTENT.projectiles).filter((p) => p.visual);
    expect(projectiles.length).toBe(8);
    for (const p of projectiles) {
      const atlas = JSON.parse(readFileSync(`public/assets/atlases/${p.visual?.atlas}.json`, 'utf8')) as { frames: Record<string, unknown> };
      expect(atlas.frames[p.visual?.frame ?? ''], p.id).toBeDefined();
    }
  });
});

describe('armadura de los muros', () => {
  const lossAfter = (defId: string): number => {
    const s = newSession();
    place(s, defId, 2, 3);
    const max = s.defenseSnapshot()[0]?.maxHp ?? 0;
    ant(s, 'obrera', 2, 4.4);
    run(s, 6);
    return max - defHp(s, defId);
  };

  it('cada mordida de 10 pierde la armadura: calabaza 7, batata 6, repollo 4, yuca 5; el fardo 10', () => {
    expect(lossAfter('fardo_paja') / lossAfter('muro_repollo')).toBeCloseTo(10 / 4, 0);
    expect(lossAfter('muro_calabaza')).toBeLessThan(lossAfter('fardo_paja'));
    expect(lossAfter('muro_repollo')).toBeLessThan(lossAfter('muro_batata'));
    expect(lossAfter('muro_batata')).toBeLessThan(lossAfter('muro_calabaza'));
  });

  it('el soldado (×2 a muros) también pierde la armadura por mordida', () => {
    const s = newSession();
    place(s, 'muro_yuca', 2, 3);
    ant(s, 'soldado', 2, 4.4);
    run(s, 5);
    const lost = 1200 - defHp(s, 'muro_yuca');
    expect(lost).toBeGreaterThan(0);
    expect(lost / 5).toBeLessThan(20); // sin armadura serían 20 por mordida
  });
});

describe('plantas de ataque a distancia', () => {
  const shoot = (defId: string, seconds: number, startX = 7): { s: MatchSession; id: number } => {
    const s = newSession();
    place(s, defId, 2, 1);
    const id = ant(s, 'soldado', 2, startX);
    run(s, seconds);
    return { s, id };
  };

  it('guisante y bellota hieren al soldado por su carril (cada uno con su proyectil)', () => {
    for (const [def, proj] of [['planta_guisante', 'guisante'], ['planta_bellota', 'bellota']] as const) {
      const s = newSession();
      place(s, def, 2, 1);
      const shots: string[] = [];
      s.events.on('projectile/spawned', (e) => shots.push(e.defId));
      const id = ant(s, 'soldado', 2, 7);
      run(s, 8);
      expect(hp(s, id), def).toBeLessThan(180);
      expect(shots.every((d) => d === proj), def).toBe(true);
    }
  });

  it('el chile prende fuego (burn) y la flor de miel ralentiza (slow)', () => {
    let { s, id } = shoot('planta_chile', 5);
    expect(status(s, id, 'burn') || hp(s, id) < 180).toBe(true);
    expect(hp(s, id)).toBeLessThan(180 - 14); // el fuego sigue quemando tras el impacto
    ({ s, id } = shoot('planta_flor_miel', 5));
    expect(status(s, id, 'slow')).toBe(true);
  });

  it('las cerezas explotan en área: hieren a las hormigas vecinas', () => {
    const s = newSession();
    place(s, 'planta_cereza', 2, 1);
    const a = ant(s, 'soldado', 2, 6);
    const b = ant(s, 'soldado', 2, 6.3);
    run(s, 8);
    expect(hp(s, a) < 180 && hp(s, b) < 180).toBe(true);
  });

  it('las de distancia usan su fotograma de disparo y al menos una cambia a producing', () => {
    const anim = content.get(CONTENT.animations);
    for (const id of DISTANCIA) expect(anim.stateClips[id]?.stateClips['producing'], id).toBeDefined();
  });
});

describe('plantas de ataque en el sitio', () => {
  it('la carnívora se come a la hormiga que llega y tarda 20 s en volver a comer', () => {
    const s = newSession();
    place(s, 'planta_carnivora', 2, 3);
    const first = ant(s, 'obrera', 2, 4.6);
    run(s, 3);
    expect(hp(s, first)).toBe(0);
    expect(present(s, 'planta_carnivora')).toBe(true);
    const second = ant(s, 'obrera', 2, 4.6);
    run(s, 12);
    expect(hp(s, second)).toBeGreaterThan(0); // aún digiriendo (la muerde, no la come)
    run(s, 10);
    expect(hp(s, second)).toBe(0); // a los ~20 s vuelve a comer
  });

  const spawned = (s: MatchSession): string[] => {
    const list: string[] = [];
    s.events.on('projectile/spawned', (e) => list.push(e.defId));
    return list;
  };
  const makeAir = (s: MatchSession, id: number): void => {
    const pos = s.ctx.world.get(id as never, 'lanePos');
    if (pos) pos.layer = 'air';
  };

  it('el cactus escupe púas al frente a las hormigas del suelo y las va debilitando', () => {
    const s = newSession();
    place(s, 'planta_cactus', 2, 3);
    const shots = spawned(s);
    const id = ant(s, 'obrera', 2, 7.5);
    run(s, 12);
    expect(shots.length).toBeGreaterThan(0);
    expect(new Set(shots)).toEqual(new Set(['pua']));
    expect(hp(s, id)).toBeLessThan(30);
    expect(defHp(s, 'planta_cactus')).toBeGreaterThan(400);
  });

  it('con una alada delante dispara la púa al aire, que solo golpea a las aladas', () => {
    const s = newSession();
    place(s, 'planta_cactus', 2, 3);
    const shots = spawned(s);
    const flyer = ant(s, 'obrera', 2, 7.5);
    makeAir(s, flyer);
    run(s, 3);
    expect(shots).toContain('pua_alta');
    expect(hp(s, flyer)).toBeLessThan(100);
  });

  it('la púa al aire deja pasar a las terrestres y la normal deja pasar a las aladas', () => {
    const s = newSession();
    const ground = ant(s, 'obrera', 2, 6);
    s.enqueue({ type: 'debug', op: { op: 'fireProjectile', projectileId: 'pua_alta', lane: 2, x: 3.5 } });
    run(s, 2);
    expect(hp(s, ground)).toBe(100);
    const flyer = ant(s, 'obrera', 3, 6);
    makeAir(s, flyer);
    s.enqueue({ type: 'debug', op: { op: 'fireProjectile', projectileId: 'pua', lane: 3, x: 3.5 } });
    run(s, 2);
    expect(hp(s, flyer)).toBe(100);
  });

  it('el tomate bomba explota al llegar la hormiga: mata en 3×3 (también el carril vecino) y desaparece', () => {
    const s = newSession();
    place(s, 'planta_tomate_bomba', 2, 3);
    const near = ant(s, 'obrera', 2, 4.4);
    const side = ant(s, 'obrera', 1, 4.2);
    const far = ant(s, 'obrera', 2, 8);
    run(s, 3);
    expect(hp(s, near)).toBe(0);
    expect(hp(s, side)).toBe(0);
    expect(hp(s, far)).toBeGreaterThan(0);
    expect(present(s, 'planta_tomate_bomba')).toBe(false);
  });

  it('la patata mina tarda 10 s en armarse y luego explota bajo la primera hormiga que la pisa', () => {
    const early = newSession();
    place(early, 'planta_patata_mina', 2, 3);
    const e1 = ant(early, 'obrera', 2, 4.6);
    run(early, 9);
    expect(hp(early, e1)).toBe(100); // sin armar: la atraviesa sin daño
    expect(present(early, 'planta_patata_mina')).toBe(true);

    const s = newSession();
    place(s, 'planta_patata_mina', 2, 3);
    run(s, 10.5);
    const id = ant(s, 'obrera', 2, 4.2);
    run(s, 4);
    expect(hp(s, id)).toBe(0);
    expect(present(s, 'planta_patata_mina')).toBe(false);
  });

  it('el diente de león ralentiza al área, no daña y se gasta', () => {
    const s = newSession();
    place(s, 'planta_diente_leon', 2, 3);
    const a = ant(s, 'soldado', 2, 4.4);
    const b = ant(s, 'soldado', 1, 3.9);
    run(s, 2.5);
    expect(status(s, a, 'slow') && status(s, b, 'slow')).toBe(true);
    expect(hp(s, a)).toBe(180);
    expect(present(s, 'planta_diente_leon')).toBe(false);
  });
});

describe('selección de 7 objetos', () => {
  const pool = content.get(CONTENT.levels)[0]?.defenses ?? [];

  it('el nivel 1 ofrece 22 objetos y se llevan 7', () => {
    const level = content.get(CONTENT.levels)[0];
    expect(pool).toHaveLength(22);
    expect(level?.loadoutSize).toBe(7);
    expect(new Set(pool).size).toBe(pool.length);
  });

  it('sanitizeLoadout quita lo ajeno y lo repetido, respeta el orden y recorta a 7', () => {
    expect(sanitizeLoadout(pool, ['gallina', 'no_existe', 'gallina', 'planta_cactus'], 7)).toEqual(['gallina', 'planta_cactus']);
    expect(sanitizeLoadout(pool, pool, 7)).toHaveLength(7);
    expect(sanitizeLoadout(pool, undefined, 7)).toEqual([]);
  });

  it('resolveLoadout usa la elección válida y, si no hay, los 7 primeros', () => {
    expect(resolveLoadout(pool, ['planta_cactus', 'muro_yuca'], 7)).toEqual(['planta_cactus', 'muro_yuca']);
    expect(resolveLoadout(pool, [], 7)).toEqual(defaultLoadout(pool, 7));
    expect(resolveLoadout(pool, ['x'], 7)).toHaveLength(7);
    expect(resolveLoadout(['a', 'b'], undefined, 7)).toEqual(['a', 'b']); // cartera pequeña: todos
    expect(resolveLoadout(pool, undefined, undefined)).toEqual(pool);
  });

  it('los ajustes guardados antiguos (sin loadouts) siguen siendo válidos', () => {
    const old = { version: 1, audio: DEFAULT_SETTINGS.audio, accessibility: DEFAULT_SETTINGS.accessibility };
    expect(SettingsSchema.parse(old).loadouts).toEqual({});
  });
});
