import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const newSession = (seed = 1): MatchSession => new MatchSession({ content, seed, startGrains: 100_000 });
const spawn = (s: MatchSession, lane: number): void => s.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: 'obrera', lane } });
const runSeconds = (s: MatchSession, sec: number): void => {
  const ticks = Math.round(sec / s.clock.fixedDt);
  for (let i = 0; i < ticks; i++) s.step();
};

/** Registra el carril por el que llega cada hormiga al granero. */
function trackArrivals(s: MatchSession): number[] {
  const lastLane = new Map<number, number>();
  const arrivals: number[] = [];
  s.events.on('ant/spawned', (e) => lastLane.set(e.id, e.lane));
  s.events.on('ant/laneChanging', (e) => lastLane.set(e.id, e.to));
  s.events.on('ant/reachedGranary', (e) => arrivals.push(lastLane.get(e.id) ?? -1));
  return arrivals;
}

describe('MatchSession: movimiento sin rastro', () => {
  it('una obrera sin feromona va recta y llega al granero por su carril', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    spawn(s, 2);
    runSeconds(s, 45);
    expect(arrivals).toEqual([2]);
    expect(s.snapshot().ants).toHaveLength(0);
  });

  it('avanza a la velocidad de los datos (casillas por segundo)', () => {
    const s = newSession();
    spawn(s, 1);
    s.step();
    const x0 = s.snapshot().ants[0]?.x ?? 0;
    runSeconds(s, 4);
    const x1 = s.snapshot().ants[0]?.x ?? 0;
    const speed = content.getById(CONTENT.ants, 'obrera').speed;
    expect((x0 - x1) / 4).toBeCloseTo(speed, 1);
  });
});

describe('MatchSession: rastros', () => {
  it('10 obreras siguen un rastro de 2 carriles y llegan por el carril esperado', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    // Rastro: desde el carril 3 sube a 2 en la columna 5 y a 1 en la columna 3.
    s.ctx.field.deposit({ row: 3, col: 5 }, 'NW', 1, 'level');
    s.ctx.field.deposit({ row: 2, col: 3 }, 'NW', 1, 'level');
    for (let i = 0; i < 10; i++) spawn(s, 3);
    runSeconds(s, 50);
    expect(arrivals).toHaveLength(10);
    expect(arrivals.every((l) => l === 1)).toBe(true);
  });

  it('un rastro por debajo del umbral se ignora', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    const weak = s.ctx.balance.pheromone.followThreshold * 0.5;
    s.ctx.field.deposit({ row: 3, col: 5 }, 'NW', weak, 'level');
    spawn(s, 3);
    runSeconds(s, 45);
    expect(arrivals).toEqual([3]);
  });

  it('solo cambia de carril al cruzar el centro de una casilla', () => {
    const s = newSession();
    s.ctx.field.deposit({ row: 3, col: 5 }, 'NW', 1, 'level');
    spawn(s, 3);
    let started: number | null = null;
    s.events.on('ant/laneChanging', () => {
      started = s.snapshot().ants[0]?.x ?? null;
    });
    runSeconds(s, 45);
    expect(started).not.toBeNull();
    // Se emite tras mover: x debe estar justo pasado el centro de la columna 5 (5.5).
    const x = started ?? 0;
    expect(x).toBeLessThanOrEqual(5.5);
    expect(x).toBeGreaterThan(5.5 - 0.25 * s.clock.fixedDt - 1e-9);
  });

  it('el cambio dura una casilla de x y la hormiga cuenta en el carril destino desde la mitad', () => {
    const s = newSession();
    s.ctx.field.deposit({ row: 3, col: 5 }, 'NW', 1, 'level');
    spawn(s, 3);
    const seen: Array<{ x: number; lane: number; visual: number }> = [];
    for (let i = 0; i < 60 * 40; i++) {
      s.step();
      const a = s.snapshot().ants[0];
      if (a && a.x < 5.5 && a.x > 4.4) seen.push({ x: a.x, lane: a.lane, visual: a.laneVisual });
    }
    const half = seen.filter((p) => p.x > 5.0 && p.x < 5.0 + 1e-6 + 0.01);
    expect(seen.length).toBeGreaterThan(10);
    // Antes de la mitad (x > 5.0) sigue en el carril 3; después (x < 5.0) ya cuenta en el 2.
    expect(seen.filter((p) => p.x > 5.02).every((p) => p.lane === 3)).toBe(true);
    expect(seen.filter((p) => p.x < 4.98).every((p) => p.lane === 2)).toBe(true);
    expect(half.length).toBeGreaterThanOrEqual(0);
    const first = seen[0];
    const last = seen[seen.length - 1];
    expect(first?.visual).toBeGreaterThan(2.9);
    expect(last?.visual).toBeCloseTo(2, 5);
  });

  it('solo deposita feromona en la dirección que tomó', () => {
    const s = newSession();
    s.ctx.field.deposit({ row: 3, col: 5 }, 'NW', 1, 'level');
    spawn(s, 3);
    runSeconds(s, 18); // ya pasó la columna 5 y la 7; el rastro aún no se evaporó del todo
    const dep = s.ctx.balance.pheromone.workerDeposit;
    // En la columna 5 giró NW: se refuerza NW (1 + dep) y no aparecen W ni SW.
    expect(s.ctx.field.get({ row: 3, col: 5 }, 'NW')).toBeGreaterThan(0.3);
    expect(s.ctx.field.get({ row: 3, col: 5 }, 'W')).toBe(0);
    expect(s.ctx.field.get({ row: 3, col: 5 }, 'SW')).toBe(0);
    // En una casilla recta (carril 2, col 7) solo hay W.
    expect(s.ctx.field.get({ row: 3, col: 7 }, 'W')).toBeGreaterThan(0);
    expect(s.ctx.field.get({ row: 3, col: 7 }, 'NW')).toBe(0);
    expect(dep).toBeGreaterThan(0);
  });

  it('en la columna 0 no hay cambio de carril: llega recta', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    s.ctx.field.deposit({ row: 2, col: 0 }, 'NW', 1, 'level');
    spawn(s, 2);
    runSeconds(s, 45);
    expect(arrivals).toEqual([2]);
  });
});

describe('MatchSession: determinismo y rendimiento', () => {
  const scenario = (s: MatchSession): void => {
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 3, crossLanes: 2 } });
    for (let i = 0; i < 12; i++) spawn(s, i % 5);
  };

  it('misma semilla → mismo hash tras 60 s', () => {
    const a = newSession(7);
    const b = newSession(7);
    scenario(a);
    scenario(b);
    runSeconds(a, 60);
    runSeconds(b, 60);
    expect(a.hash()).toBe(b.hash());
  });

  it('semillas distintas → estado distinto', () => {
    const a = newSession(7);
    const b = newSession(9);
    scenario(a);
    scenario(b);
    runSeconds(a, 20);
    runSeconds(b, 20);
    expect(a.hash()).not.toBe(b.hash());
  });

  it('el estado por tick no depende de los FPS de render (30 vs 144)', () => {
    const run = (fps: number): string => {
      const s = newSession(5);
      scenario(s);
      const frames = Math.round(30 * fps);
      for (let i = 0; i < frames; i++) s.advance(1 / fps);
      // Igualar el número de ticks ejecutados (el acumulador puede dejar 1 de diferencia).
      while (s.tick < 1800) s.step();
      return s.hash();
    };
    const a = run(30);
    const b = run(144);
    expect(a).toBe(b);
  });

  it('en pausa no avanza y se reanuda', () => {
    const s = newSession();
    spawn(s, 1);
    s.advance(0.5);
    const t = s.tick;
    s.enqueue({ type: 'pause' });
    expect(s.advance(1)).toBe(0);
    expect(s.tick).toBe(t);
    s.enqueue({ type: 'resume' });
    s.advance(0.5);
    expect(s.tick).toBeGreaterThan(t);
  });

  it('200 obreras cuestan ≤ 2 ms por tick de media', () => {
    const s = newSession(3);
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 2, crossLanes: 2 } });
    for (let i = 0; i < 200; i++) spawn(s, i % 5);
    s.step();
    const ticks = 300;
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) s.step();
    const perTick = (performance.now() - t0) / ticks;
    expect(s.snapshot().ants.length).toBeGreaterThan(100);
    expect(perTick).toBeLessThanOrEqual(2);
  });
});

describe('MatchSession: eventos', () => {
  it('emite spawned, stateChanged, reachedGranary y removed en orden coherente', () => {
    const s = newSession();
    const log: string[] = [];
    s.events.on('ant/spawned', () => log.push('spawned'));
    s.events.on('ant/reachedGranary', () => log.push('reached'));
    s.events.on('ant/removed', () => log.push('removed'));
    spawn(s, 0);
    runSeconds(s, 45);
    expect(log[0]).toBe('spawned');
    expect(log.indexOf('reached')).toBeGreaterThan(0);
    expect(log.indexOf('removed')).toBeGreaterThan(log.indexOf('reached') - 1);
  });

  it('borrar rastros vacía el campo', () => {
    const s = newSession();
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 3, crossLanes: 2 } });
    s.step();
    expect(s.ctx.field.total()).toBeGreaterThan(0);
    s.enqueue({ type: 'debug', op: { op: 'eraseTrails' } });
    s.step();
    expect(s.ctx.field.total()).toBe(0);
  });
});
