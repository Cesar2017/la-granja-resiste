import { describe, expect, it } from 'vitest';
import { playLevel } from './bot';

describe('bot de simulación: nivel 1 (huerto_manana)', () => {
  it('con una estrategia fija gana en 4–6 min de partida', () => {
    for (const seed of [1, 2, 3]) {
      const run = playLevel({ seed });
      expect(run.result?.outcome, `semilla ${seed}`).toBe('won');
      expect(run.seconds, `semilla ${seed}`).toBeGreaterThanOrEqual(240);
      expect(run.seconds, `semilla ${seed}`).toBeLessThanOrEqual(360);
    }
  }, 60_000);

  it('es determinista: misma semilla, mismo resultado y mismo estado final', () => {
    const a = playLevel({ seed: 5 });
    const b = playLevel({ seed: 5 });
    expect(a.seconds).toBe(b.seconds);
    expect(a.session.hash()).toBe(b.session.hash());
  }, 60_000);

  it('con 2 s de reacción alcanza a poner tiza durante el aviso (5 s)', () => {
    const run = playLevel({ seed: 1, reaction: 2 });
    expect(run.warningPlacements).toBeGreaterThan(0);
  }, 60_000);
});
