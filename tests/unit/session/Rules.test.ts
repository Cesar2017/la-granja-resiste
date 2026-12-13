import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import type { LevelDef, Segment } from '../../../src/game/content/schemas/levels';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const base = content.get(CONTENT.levels)[0] as LevelDef;
const tiny = (segments: Segment[]): LevelDef => ({ ...base, script: { ...base.script, segments } });
const open = (segments: Segment[] = [{ type: 'calm', duration: 1 }]): MatchSession => new MatchSession({ content, seed: 1, level: tiny(segments), startGrains: 0 });
const steps = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};

describe('reglas de la partida', () => {
  it('gana cuando el guion termina y no queda ninguna hormiga viva', () => {
    const s = open();
    const won: unknown[] = [];
    s.events.on('game/won', (e) => won.push(e.result));
    steps(s, 2);
    expect(s.result?.outcome).toBe('won');
    expect(won).toHaveLength(1);
    expect(s.result?.stars).toBe(3);
  });

  it('no gana mientras haya una hormiga viva', () => {
    const s = open();
    s.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: 'obrera', lane: 0 } });
    steps(s, 3);
    expect(s.ctx.waves?.finished).toBe(true);
    expect(s.result).toBeNull();
  });

  it('pierde cuando el granero llega a 0', () => {
    const s = open([{ type: 'calm', duration: 100 }]);
    const lost: unknown[] = [];
    s.events.on('game/lost', (e) => lost.push(e.result));
    s.ctx.rules.damageGranary(100);
    steps(s, 0.1);
    expect(s.result).toMatchObject({ outcome: 'lost', stars: 0, granaryHp: 0 });
    expect(lost).toHaveLength(1);
  });

  it('las estrellas: ★ granero hasta la mitad, ★★ por encima, ★★★ intacto', () => {
    const stars = (damage: number): number | undefined => {
      const s = open();
      s.ctx.rules.damageGranary(damage);
      steps(s, 2);
      return s.result?.stars;
    };
    expect(stars(0)).toBe(3);
    expect(stars(10)).toBe(2);
    expect(stars(50)).toBe(1);
    expect(stars(90)).toBe(1);
  });

  it('al terminar la simulación se congela', () => {
    const s = open();
    steps(s, 2);
    const t = s.tick;
    const time = s.ctx.rules.time;
    steps(s, 1);
    s.advance(1);
    expect(s.tick).toBe(t);
    expect(s.ctx.rules.time).toBe(time);
  });

  it('una hormiga que llega al granero le resta su daño y se cuenta', () => {
    const s = open([{ type: 'calm', duration: 100 }]);
    s.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: 'soldado', lane: 2 } });
    steps(s, 80);
    expect(s.granary.hp).toBeLessThan(s.granary.max);
    expect(s.granary.hp).toBe(s.granary.max - content.getById(CONTENT.ants, 'soldado').granaryDamage);
  });

  it('sin nivel (modo libre) no hay victoria ni derrota', () => {
    const s = new MatchSession({ content, seed: 1 });
    s.ctx.rules.damageGranary(1000);
    steps(s, 5);
    expect(s.result).toBeNull();
    expect(s.waveProgress()).toBeNull();
  });
});

describe('soldado', () => {
  it('muerde el doble a los muros y es más duro que la obrera', () => {
    const sol = content.getById(CONTENT.ants, 'soldado');
    const obr = content.getById(CONTENT.ants, 'obrera');
    expect(sol.health).toBeGreaterThan(obr.health);
    expect(JSON.stringify(sol)).toContain('"muro":2');
  });
});
