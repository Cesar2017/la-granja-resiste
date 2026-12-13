import { describe, expect, it } from 'vitest';
import { createAnt } from '../../../src/game/ants/AntFactory';
import { CONTENT, loadContent, validateContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { crossCheckScenarios, type ScenarioDef } from '../../../src/game/content/schemas/scenarios';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const scenarios = content.get(CONTENT.scenarios);
const byId = (id: string) => scenarios.find((s) => s.id === id);
const sc = (id: string): ScenarioDef => {
  const found = byId(id);
  if (!found) throw new Error(`falta el escenario ${id}`);
  return found;
};
const run = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};

describe('scenarios.json', () => {
  it('trae los 5 escenarios del diseño con su momento del día', () => {
    expect(scenarios.map((s) => s.id)).toEqual(['huerto_manana', 'maizal_mediodia', 'tarde_lluvia', 'establo_noche', 'frente_nido']);
    expect(byId('huerto_manana')?.timeOfDay).toBe('manana');
    expect(byId('maizal_mediodia')?.timeOfDay).toBe('mediodia');
    expect(byId('establo_noche')?.timeOfDay).toBe('noche');
  });

  it('solo la tarde de lluvia llueve, y solo el establo tiene faroles', () => {
    expect(scenarios.filter((s) => s.weather === 'lluvia').map((s) => s.id)).toEqual(['tarde_lluvia']);
    expect(scenarios.filter((s) => s.lighting.lights.length > 0).map((s) => s.id)).toEqual(['establo_noche']);
  });

  it('cada nivel apunta a un escenario que existe y un nivel con escenario desconocido se rechaza', () => {
    const levels = content.get(CONTENT.levels);
    expect(crossCheckScenarios(levels, scenarios)).toEqual([]);
    const bad = crossCheckScenarios(levels.map((l) => ({ ...l, scenario: 'no_existe' })), scenarios);
    expect(bad).toHaveLength(levels.length);
    expect(bad.every((i) => i.code === 'unknown_ref')).toBe(true);
  });

  it('un color mal escrito no pasa la validación', () => {
    const broken = scenarios.map((s, i) => (i === 0 ? { ...s, palette: { ...s.palette, backdrop: 'verde' } } : s));
    const result = validateContent({ ...rawContent, scenarios: broken });
    expect(result.ok).toBe(false);
  });
});

describe('lluvia y charcos llenos', () => {
  /** Casillas que recorre una obrera en 4 s cruzando un charco, con o sin lluvia. */
  const travelled = (opts: { scenario?: string; rain?: boolean }): number => {
    const s = new MatchSession({ content, seed: 1, startGrains: 1000, ...(opts.scenario ? { scenario: sc(opts.scenario) } : {}) });
    for (const col of [3, 4, 5, 6]) s.ctx.grid.setTerrain({ row: 2, col }, 'charco');
    if (opts.rain) s.enqueue({ type: 'castAbility', abilityId: 'lluvia' });
    s.step();
    const id = createAnt(s.ctx, 'obrera', 2, 6.5);
    const x0 = s.ctx.world.get(id, 'lanePos')?.x ?? 0;
    run(s, 4);
    return x0 - (s.ctx.world.get(id, 'lanePos')?.x ?? 0);
  };

  it('el escenario de lluvia deja la marca wet toda la partida', () => {
    const s = new MatchSession({ content, seed: 1, scenario: sc('tarde_lluvia') });
    expect(s.ctx.flags.has('wet')).toBe(true);
    const dry = new MatchSession({ content, seed: 1, scenario: sc('huerto_manana') });
    expect(dry.ctx.flags.has('wet')).toBe(false);
  });

  it('el charco lleno (wetVariant) frena más que el seco', () => {
    const dry = travelled({});
    const wet = travelled({ scenario: 'tarde_lluvia' });
    expect(wet).toBeLessThan(dry);
  });

  it('el poder lluvia también llena los charcos y los vacía al acabar', () => {
    const s = new MatchSession({ content, seed: 1, startGrains: 1000, abilitiesReady: true });
    s.enqueue({ type: 'castAbility', abilityId: 'lluvia' });
    s.step();
    expect(s.ctx.flags.has('wet')).toBe(true);
    run(s, 9);
    expect(s.ctx.flags.has('wet')).toBe(false);
  });

  it('el poder lluvia al acabar no apaga la lluvia del escenario', () => {
    const s = new MatchSession({ content, seed: 1, startGrains: 1000, abilitiesReady: true, scenario: sc('tarde_lluvia') });
    s.enqueue({ type: 'castAbility', abilityId: 'lluvia' });
    run(s, 10);
    expect(s.ctx.flags.has('wet')).toBe(true);
  });
});
