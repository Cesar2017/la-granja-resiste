import { describe, expect, it } from 'vitest';
import { playLevel, type SkillName } from '../sim/bot';

/** Muestra pequeña (la tabla completa de 200 partidas por nivel está en `docs/BALANCE_REPORT.md`). */
const rate = (levelId: string, skill: SkillName, difficulty: string, n: number): number => {
  let won = 0;
  for (let seed = 1; seed <= n; seed++) if (playLevel({ seed, levelId, skill, difficulty, maxSeconds: 900 }).result?.outcome === 'won') won++;
  return won / n;
};

describe('balance: el bot con pericia', () => {
  it('es reproducible: misma semilla y pericia, misma partida', () => {
    const a = playLevel({ seed: 4, levelId: 'tarde_lluvia', skill: 'medio' });
    const b = playLevel({ seed: 4, levelId: 'tarde_lluvia', skill: 'medio' });
    expect(a.session.hash()).toBe(b.session.hash());
    expect(a.seconds).toBe(b.seconds);
  }, 60_000);

  it('el perfecto gana siempre, y más pericia no empeora: perfecto ≥ medio ≥ torpe', () => {
    const level = 'tarde_lluvia';
    expect(rate(level, 'perfecto', 'normal', 3)).toBe(1);
    const medio = rate(level, 'medio', 'normal', 20);
    const torpe = rate(level, 'torpe', 'normal', 20);
    expect(medio).toBeGreaterThanOrEqual(torpe);
    expect(medio).toBeGreaterThan(0.4);
    expect(medio).toBeLessThan(1);
  }, 180_000);

  it('la dificultad se nota: tranquila ≥ normal ≥ tormenta para el bot medio', () => {
    const level = 'tarde_lluvia';
    const easy = rate(level, 'medio', 'tranquila', 20);
    const normal = rate(level, 'medio', 'normal', 20);
    const hard = rate(level, 'medio', 'tormenta', 20);
    expect(easy).toBeGreaterThanOrEqual(normal);
    expect(normal).toBeGreaterThanOrEqual(hard);
  }, 180_000);
});
