import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import type { LevelDef, Segment } from '../../../src/game/content/schemas/levels';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const base = content.get(CONTENT.levels)[0] as LevelDef;
const level = (segments: Segment[]): LevelDef => ({ ...base, script: { ...base.script, segments } });
const sessionOf = (segments: Segment[], seed = 1): MatchSession => new MatchSession({ content, seed, level: level(segments), startGrains: 0 });
const final = (extra: Partial<Extract<Segment, { type: 'avalanche' }>> = {}): Segment => ({
  type: 'avalanche', kind: 'final', multiplier: [3, 3], base: [{ antId: 'obrera', count: 10 }], crossLanes: 0, lane: 'random', ...extra,
});
const steps = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};

interface Log { spawns: Array<{ t: number; lane: number; typeId: string }>; warnings: Array<{ t: number; lane: number; seconds: number }>; calms: number[]; started: Array<{ kind: string; count: number }>; }
const watch = (s: MatchSession): Log => {
  const log: Log = { spawns: [], warnings: [], calms: [], started: [] };
  const now = (): number => s.ctx.rules.time;
  s.events.on('ant/spawned', (e) => log.spawns.push({ t: now(), lane: e.lane, typeId: e.typeId }));
  s.events.on('wave/warning', (e) => log.warnings.push({ t: now(), lane: e.lane, seconds: e.seconds }));
  s.events.on('wave/calm', () => log.calms.push(now()));
  s.events.on('wave/started', (e) => log.started.push({ kind: e.kind, count: e.count }));
  return log;
};

describe('avalancha', () => {
  it('la final lleva base × multiplicador hormigas por UN carril (30 obreras en el nivel 1)', () => {
    const s = sessionOf([final()], 4);
    const log = watch(s);
    steps(s, 30);
    expect(log.spawns).toHaveLength(30);
    expect(new Set(log.spawns.map((x) => x.lane)).size).toBe(1);
    expect(log.spawns.every((x) => x.typeId === 'obrera')).toBe(true);
    expect(log.started).toEqual([{ kind: 'final', count: 30 }]);
  });

  it('avisa y la primera hormiga aparece 5 s después (±1 tick)', () => {
    const s = sessionOf([final()]);
    const log = watch(s);
    steps(s, 12);
    const w = log.warnings[0];
    const first = log.spawns[0];
    expect(w?.seconds).toBe(5);
    expect(first && w ? first.t - w.t : -1).toBeGreaterThanOrEqual(5 - 2 / 60);
    expect(first && w ? first.t - w.t : 99).toBeLessThanOrEqual(5 + 2 / 60);
  });

  it('pinta el rastro por el carril de entrada desde el aviso', () => {
    const s = sessionOf([final({ lane: { fixed: 2 } })]);
    steps(s, 1);
    expect(s.ctx.field.total()).toBeGreaterThan(0);
    expect(s.waveProgress()?.warningLeft).toBeGreaterThan(3.9);
  });

  it('la media avalancha da 3–4 × base y deja 15 s de calma', () => {
    const mid: Segment = { type: 'avalanche', kind: 'mid', multiplier: [3, 4], base: [{ antId: 'obrera', count: 3 }], crossLanes: 0, lane: 'random' };
    const s = sessionOf([mid, final()], 9);
    const log = watch(s);
    steps(s, 30);
    const count = log.started[0]?.count ?? 0;
    expect([9, 12]).toContain(count);
    const calm = log.calms[0];
    expect(calm).toBeDefined();
    // La segunda avalancha avisa justo cuando acaba la calma: 15 s.
    steps(s, 20);
    const second = log.warnings[1];
    expect(second && calm ? second.t - calm : -1).toBeGreaterThanOrEqual(15 - 1 / 60);
    expect(second && calm ? second.t - calm : 99).toBeLessThanOrEqual(15 + 2 / 60);
  });
});

describe('oleadas', () => {
  const wave = (budget: number): Segment => ({ type: 'wave', budget, pool: [{ antId: 'obrera', weight: 3 }, { antId: 'soldado', weight: 1 }], lanes: 'random', spacing: 2 });
  const composition = (seed: number): string[] => {
    const s = sessionOf([wave(8), { type: 'calm', duration: 1 }], seed);
    const log = watch(s);
    steps(s, 30);
    return log.spawns.map((x) => `${x.typeId}@${x.lane}`);
  };

  it('el presupuesto de amenaza se respeta', () => {
    const threat = (id: string): number => content.getById(CONTENT.ants, id).threat;
    for (let seed = 1; seed <= 10; seed++) {
      const spent = composition(seed).reduce((n, x) => n + threat(x.split('@')[0] ?? ''), 0);
      expect(spent).toBeLessThanOrEqual(8);
      expect(spent).toBeGreaterThanOrEqual(7);
    }
  });

  it('la misma semilla da el mismo guion y otra semilla uno distinto', () => {
    expect(composition(5)).toEqual(composition(5));
    const all = new Set(Array.from({ length: 12 }, (_, i) => composition(i + 1).join()));
    expect(all.size).toBeGreaterThan(1);
  });

  it('el carril fijo se respeta y las hormigas salen espaciadas', () => {
    const s = sessionOf([{ ...wave(4), lanes: { fixed: 3 } } as Segment, { type: 'calm', duration: 1 }]);
    const log = watch(s);
    steps(s, 20);
    expect(new Set(log.spawns.map((x) => x.lane))).toEqual(new Set([3]));
    expect((log.spawns[1]?.t ?? 0) - (log.spawns[0]?.t ?? 0)).toBeCloseTo(2, 1);
  });

  it('el jefe sale en su carril', () => {
    const s = sessionOf([{ type: 'boss', antId: 'soldado', lane: 1 }, final()]);
    const log = watch(s);
    steps(s, 2);
    expect(log.spawns[0]).toMatchObject({ typeId: 'soldado', lane: 1 });
    expect(log.started[0]).toEqual({ kind: 'boss', count: 1 });
  });

  it('el guion termina y avisa', () => {
    const s = sessionOf([{ type: 'calm', duration: 2 }]);
    let finished = -1;
    s.events.on('wave/scriptFinished', (e) => (finished = e.time));
    steps(s, 3);
    expect(finished).toBeCloseTo(2, 1);
    expect(s.ctx.waves?.finished).toBe(true);
  });
});

describe('director adaptativo', () => {
  const waveSeg: Segment = { type: 'wave', budget: 3, pool: [{ antId: 'obrera', weight: 1 }], lanes: 'random', spacing: 1 };
  const script = (): Segment[] => [{ type: 'calm', duration: 40 }, waveSeg, { type: 'calm', duration: 1 }];

  it('si el granero sufre, retrasa la oleada, con tope total', () => {
    const s = sessionOf(script());
    const delays: number[] = [];
    s.events.on('director/delayed', (e) => delays.push(e.seconds));
    for (let i = 0; i < 40; i++) {
      s.ctx.rules.damageGranary(1);
      steps(s, 1);
    }
    steps(s, 20);
    const cfg = content.get(CONTENT.balance).director.hardDelay;
    expect(delays.length).toBeGreaterThan(0);
    expect(s.ctx.waves?.adaptive.delayedTotal ?? 99).toBeLessThanOrEqual(cfg.maxTotal);
    expect(delays.every((d) => d <= cfg.seconds)).toBe(true);
  });

  it('si va sobrado solo suma una Alada o Ladrona (si existen), nunca toca la vida', () => {
    const s = new MatchSession({ content, seed: 2, level: level(script()), startGrains: 5000 });
    const log = watch(s);
    steps(s, 60);
    const ids = new Set(content.get(CONTENT.ants).map((a) => a.id));
    const allowed = new Set(['obrera', 'alada', 'ladrona']);
    expect(log.spawns.every((x) => allowed.has(x.typeId))).toBe(true);
    const extra = log.spawns.filter((x) => x.typeId !== 'obrera');
    expect(extra.length).toBeLessThanOrEqual(1);
    for (const x of extra) expect(ids.has(x.typeId)).toBe(true);
    const obreraHp = content.getById(CONTENT.ants, 'obrera').health;
    for (const id of s.ctx.world.query('ant', 'health')) {
      const kind = s.ctx.world.get(id, 'kind');
      if (kind?.defId === 'obrera') expect(s.ctx.world.get(id, 'health')?.max).toBe(obreraHp);
    }
  });

  it('con la misma semilla las decisiones son las mismas', () => {
    const run = (): string => {
      const s = new MatchSession({ content, seed: 3, level: level(script()), startGrains: 5000 });
      steps(s, 60);
      return JSON.stringify(s.ctx.waves?.adaptive.decisions);
    };
    expect(run()).toBe(run());
  });
});
