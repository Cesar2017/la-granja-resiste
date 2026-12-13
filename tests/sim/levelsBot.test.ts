import { describe, expect, it } from 'vitest';
import { playLevel } from './bot';

const LEVELS = ['maizal_mediodia', 'tarde_lluvia', 'establo_noche', 'frente_nido'] as const;

describe('bot de simulación: niveles 2–5', () => {
  for (const levelId of LEVELS) {
    it(`${levelId}: con su estrategia fija gana en 4–6 min en las semillas 1–3`, () => {
      for (const seed of [1, 2, 3]) {
        const run = playLevel({ seed, levelId });
        expect(run.result?.outcome, `${levelId} semilla ${seed}`).toBe('won');
        expect(run.seconds, `${levelId} semilla ${seed}`).toBeGreaterThanOrEqual(240);
        expect(run.seconds, `${levelId} semilla ${seed}`).toBeLessThanOrEqual(360);
      }
    }, 120_000);
  }

  it('es determinista en el último nivel', () => {
    const a = playLevel({ seed: 5, levelId: 'frente_nido' });
    const b = playLevel({ seed: 5, levelId: 'frente_nido' });
    expect(a.seconds).toBe(b.seconds);
    expect(a.session.hash()).toBe(b.session.hash());
  }, 120_000);
});
