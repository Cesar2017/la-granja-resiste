import { describe, expect, it } from 'vitest';
import { GameClock } from '../../../src/engine/core/GameClock';

/** Simula `seconds` de tiempo real a un FPS dado y devuelve el reloj tras ejecutar los ticks. */
function run(fps: number, seconds: number): GameClock {
  const clock = new GameClock();
  const frames = Math.round(fps * seconds);
  for (let i = 0; i < frames; i++) {
    const { ticks } = clock.advance(1 / fps);
    for (let t = 0; t < ticks; t++) clock.step();
  }
  return clock;
}

describe('GameClock', () => {
  it('ejecuta 60 ticks por segundo a 60 FPS', () => {
    expect(run(60, 10).tick).toBe(600);
  });

  it('da el mismo número de ticks a 30, 60 y 144 FPS (±1 tick)', () => {
    for (const fps of [30, 144]) {
      expect(Math.abs(run(fps, 10).tick - 600)).toBeLessThanOrEqual(1);
    }
  });

  it('time = tick * fixedDt exactamente', () => {
    const c = run(144, 3);
    expect(c.time).toBe(c.tick * c.fixedDt);
  });

  it('limita a 5 ticks por frame y descarta el resto (anti espiral)', () => {
    const c = new GameClock();
    expect(c.advance(0.25).ticks).toBe(5);
    expect(c.advance(0).ticks).toBe(0);
  });

  it('limita realDt a 0.25 s (pestaña en segundo plano)', () => {
    const c = new GameClock(60, 1000);
    expect(c.advance(60).ticks).toBe(15);
  });

  it('timeScale 0 pausa y 2 duplica', () => {
    const c = new GameClock();
    c.timeScale = 0;
    expect(c.advance(1 / 60).ticks).toBe(0);
    c.timeScale = 2;
    expect(c.advance(1 / 60).ticks).toBe(2);
  });

  it('alpha está en [0,1) y refleja el resto del acumulador', () => {
    const c = new GameClock();
    const { ticks, alpha } = c.advance(1.5 / 60);
    expect(ticks).toBe(1);
    expect(alpha).toBeCloseTo(0.5, 6);
    expect(alpha).toBeLessThan(1);
  });

  it('ignora dt negativo', () => {
    expect(new GameClock().advance(-1).ticks).toBe(0);
  });

  it('reset vuelve a cero', () => {
    const c = run(60, 1);
    c.reset();
    expect(c.tick).toBe(0);
    expect(c.time).toBe(0);
  });
});
