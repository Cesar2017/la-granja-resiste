import { describe, expect, it } from 'vitest';
import { Profiler } from '../../src/engine/perf';
import { loadContent } from '../../src/game/content/loadContent';
import { rawContent } from '../../src/game/content/rawContent';
import { MatchSession } from '../../src/game/session';

const content = loadContent(rawContent);
const MIX = ['molino_viento', 'fardo_paja', 'gallina', 'planta_guisante', 'catapulta_calabazas', 'planta_cactus'];

/** Escenario de estrés de la Fase 12: tablero lleno (45 defensas), 200 hormigas y todos los proyectiles que salgan. */
function stressSession(profiler?: Profiler): MatchSession {
  const s = new MatchSession({ content, seed: 11, startGrains: 1_000_000, ...(profiler ? { profiler } : {}) });
  let n = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 9; col++) {
      // Las hormigas entran por la derecha: delante, defensas; atrás, economía.
      const defId = col === 0 ? 'molino_viento' : (MIX[(row + col) % MIX.length] ?? 'fardo_paja');
      s.enqueue({ type: 'place', defId, cell: { row, col } });
      n++;
    }
  }
  expect(n).toBe(45);
  s.step();
  for (let i = 0; i < 200; i++) s.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: i % 7 === 0 ? 'soldado' : 'obrera', lane: i % 5 } });
  return s;
}

describe('estrés (200 hormigas, 45 defensas)', () => {
  it('el tablero queda lleno y las 200 hormigas existen', () => {
    const s = stressSession();
    s.step();
    expect(s.defenseSnapshot().length).toBeGreaterThanOrEqual(40);
    expect(s.snapshot().ants.length).toBeGreaterThanOrEqual(190); // alguna ya cayó ante las defensas
  });

  it('un tick cuesta de media ≤ 4 ms (presupuesto de la simulación) y el Profiler lo desglosa', () => {
    const prof = new Profiler();
    const s = stressSession(prof);
    for (let i = 0; i < 30; i++) s.step(); // calentamiento
    prof.reset();
    const ticks = 600;
    let maxProjectiles = 0;
    for (let i = 0; i < ticks; i++) {
      s.step();
      if (i % 10 === 0) maxProjectiles = Math.max(maxProjectiles, s.ctx.projectiles.active.length);
    }
    const timings = prof.snapshot();
    const tick = timings.find((t) => t.id === 'tick');
    expect(tick?.calls).toBe(ticks);
    expect(tick?.avgMs ?? 99).toBeLessThanOrEqual(4);
    expect(timings.length).toBeGreaterThan(10); // un registro por sistema
    // Se imprime para el informe: dónde se va el tiempo.
    console.log(`estrés: tick medio ${tick?.avgMs.toFixed(3)} ms, peor ${tick?.maxMs.toFixed(2)} ms, proyectiles ≤ ${maxProjectiles}; más costosos: ${timings.filter((t) => t.id !== 'tick').slice(0, 4).map((t) => `${t.id} ${t.avgMs.toFixed(3)}`).join(', ')}`);
  }, 60_000);

  it('medir no altera la simulación: mismo hash con y sin Profiler', () => {
    const a = stressSession();
    const b = stressSession(new Profiler());
    for (let i = 0; i < 200; i++) {
      a.step();
      b.step();
    }
    expect(b.hash()).toBe(a.hash());
  }, 60_000);
});
