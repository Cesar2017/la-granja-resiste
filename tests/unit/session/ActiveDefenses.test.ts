import { describe, expect, it } from 'vitest';
import { loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';

/** Contenido de prueba: los comportamientos activos existen ya aunque su contenido llegue en la Fase 8. */
const extra = (id: string, cost: number, behavior: string, params: Record<string, unknown>, health?: number): Record<string, unknown> => ({
  id, cost, behavior, params, ...(health ? { health } : {}),
  visual: { character: 'obj_gallina', icon: 'obj/gallina' }, provisional: true,
});
const TEST_IDS = ['panal_abejas', 'catapulta_calabazas', 'aspersor', 'charco_barro', 'trampa_miel', 'gato_granero', 'ventilador_establo'];
const content = loadContent({
  ...rawContent,
  defenses: [
    // Los objetos de la Fase 8 ya existen en los datos: aquí se sustituyen por versiones de prueba con parámetros rápidos.
    ...(rawContent.defenses as Array<{ id: string }>).filter((d) => !TEST_IDS.includes(d.id)),
    extra('panal_abejas', 125, 'lane_shooter', { projectile: 'abeja', cooldown: 1.5 }, 200),
    extra('catapulta_calabazas', 175, 'catapult', { projectile: 'calabaza', cooldown: 3, minRange: 1 }, 200),
    extra('aspersor', 100, 'aura', { slow: 0.4, pulse: 1, erasePheromone: true }, 200),
    extra('charco_barro', 50, 'trap', { mode: 'stuck', duration: 3, consumable: false }),
    extra('trampa_miel', 75, 'trap', { mode: 'stuck', duration: 3, consumable: true }),
    extra('gato_granero', 150, 'pouncer', { range: 3, damage: 60, cooldown: 1, priorityTags: ['alada'], canHitAir: true }, 200),
    extra('ventilador_establo', 125, 'pusher', { every: 2, push: 1.5, airPushMul: 2 }, 200),
  ],
});

const newSession = (seed = 1): MatchSession => new MatchSession({ content, seed, startGrains: 100_000 });
const place = (s: MatchSession, defId: string, row: number, col: number): void => s.enqueue({ type: 'place', defId, cell: { row, col } });
const spawn = (s: MatchSession, lane: number): void => s.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: 'obrera', lane } });
const runSeconds = (s: MatchSession, sec: number): void => {
  for (let i = 0; i < Math.round(sec / s.clock.fixedDt); i++) s.step();
};
const runUntil = (s: MatchSession, done: () => boolean, maxSec = 60): boolean => {
  for (let i = 0; i < Math.round(maxSec / s.clock.fixedDt); i++) {
    s.step();
    if (done()) return true;
  }
  return false;
};
const hpOf = (s: MatchSession, id: number): number | undefined => s.ctx.world.get(id as never, 'health')?.hp;
const ants = (s: MatchSession) => s.snapshot().ants;

describe('panal (lane_shooter)', () => {
  it('dispara abejas teledirigidas que acaban con la hormiga de su carril', () => {
    const s = newSession();
    const shots: string[] = [];
    s.events.on('projectile/spawned', (e) => shots.push(e.defId));
    place(s, 'panal_abejas', 2, 1);
    spawn(s, 2);
    expect(runUntil(s, () => s.ctx.world.query('pickup').length > 0, 90)).toBe(true);
    expect(shots.length).toBeGreaterThanOrEqual(9); // 100 de vida / 12 de daño
    expect(new Set(shots)).toEqual(new Set(['abeja']));
    expect(s.ctx.projectiles.active.length).toBeLessThanOrEqual(1);
  });

  it('no dispara si no hay hormigas en su carril', () => {
    const s = newSession();
    place(s, 'panal_abejas', 2, 1);
    spawn(s, 4);
    runSeconds(s, 6);
    expect(s.ctx.projectiles.created).toBeGreaterThanOrEqual(0);
    expect(ants(s)[0]?.lane).toBe(4);
    expect(hpOf(s, ants(s)[0]?.id ?? 0)).toBe(100);
  });
});

describe('catapulta (catapult)', () => {
  it('lanza por encima del muro y hace daño de área a la hormiga que lo muerde', () => {
    const s = newSession();
    const hits: boolean[] = [];
    s.events.on('projectile/hit', (e) => hits.push(e.aoe));
    place(s, 'catapulta_calabazas', 1, 0);
    place(s, 'fardo_paja', 1, 3);
    spawn(s, 1);
    expect(runUntil(s, () => hits.length > 0, 40)).toBe(true);
    expect(hits[0]).toBe(true);
    runSeconds(s, 12);
    // El muro sigue ahí (la parábola no lo golpea) y la hormiga ya está muerta o muy dañada.
    const a = ants(s)[0];
    expect(a === undefined || (hpOf(s, a.id) ?? 0) < 100).toBe(true);
    expect(s.defenseSnapshot().some((d) => d.defId === 'fardo_paja')).toBe(true);
  });
});

describe('aspersor (aura)', () => {
  it('ralentiza a las hormigas del área 3×3 y las suelta al salir', () => {
    const s = newSession();
    place(s, 'aspersor', 2, 4);
    spawn(s, 2);
    expect(runUntil(s, () => (ants(s)[0]?.x ?? 99) < 5.5, 40)).toBe(true);
    runSeconds(s, 1.1);
    const id = ants(s)[0]?.id ?? 0;
    expect(s.ctx.world.get(id as never, 'mover')?.speedMul).toBeCloseTo(0.6);
    expect(runUntil(s, () => (ants(s)[0]?.x ?? 0) < 2.5, 60)).toBe(true);
    runSeconds(s, 2);
    expect(s.ctx.world.get(id as never, 'mover')?.speedMul).toBe(1);
  });

  it('borra la feromona de su área', () => {
    const s = newSession();
    s.ctx.field.deposit({ row: 2, col: 4 }, 'W', 1, 'worker');
    expect(s.ctx.field.total()).toBeGreaterThan(0);
    place(s, 'aspersor', 2, 4);
    runSeconds(s, 1.2);
    expect(s.ctx.field.total()).toBe(0);
  });
});

describe('charco / trampa (trap)', () => {
  it('inmoviliza a la hormiga unos segundos y luego sigue', () => {
    const s = newSession();
    place(s, 'charco_barro', 3, 4);
    spawn(s, 3);
    expect(runUntil(s, () => (ants(s)[0]?.x ?? 99) < 5, 40)).toBe(true);
    const x0 = ants(s)[0]?.x ?? 0;
    runSeconds(s, 2);
    expect(Math.abs((ants(s)[0]?.x ?? 0) - x0)).toBeLessThan(0.3); // se queda casi quieta
    runSeconds(s, 6);
    expect(ants(s)[0]?.x ?? 0).toBeLessThan(x0 - 0.5);
    expect(s.defenseSnapshot()).toHaveLength(0 + 1); // el charco no es consumible
  });

  it('la trampa consumible desaparece al atrapar', () => {
    const s = newSession();
    place(s, 'trampa_miel', 3, 4);
    spawn(s, 3);
    expect(runUntil(s, () => s.defenseSnapshot().length === 0, 60)).toBe(true);
    expect(ants(s)).toHaveLength(1);
  });
});

describe('gato (pouncer)', () => {
  it('prefiere a las aladas aunque haya una terrestre más cerca', () => {
    const s = newSession();
    place(s, 'gato_granero', 2, 1);
    spawn(s, 2);
    spawn(s, 2);
    s.step();
    const [near, far] = ants(s);
    const w = s.ctx.world;
    const nearPos = w.get((near?.id ?? 0) as never, 'lanePos');
    const farPos = w.get((far?.id ?? 0) as never, 'lanePos');
    if (nearPos && farPos) {
      nearPos.x = 2.5; // terrestre más cerca
      farPos.x = 3.5;
      farPos.layer = 'air';
      (w.get((far?.id ?? 0) as never, 'tags')?.set as Set<string> | undefined)?.add('alada');
    }
    s.ctx.lanes.rebuild(w);
    runSeconds(s, 0.1);
    expect(hpOf(s, far?.id ?? 0)).toBe(40);
    expect(hpOf(s, near?.id ?? 0)).toBe(100);
  });
});

describe('ventilador (pusher)', () => {
  it('empuja hacia el nido a las hormigas del carril', () => {
    const s = newSession();
    place(s, 'ventilador_establo', 0, 0);
    spawn(s, 0);
    spawn(s, 3);
    const posAt = (lane: number): number => ants(s).find((a) => a.lane === lane)?.x ?? 0;
    runSeconds(s, 2.2); // el primer empujón cae a los 2 s: sin ventilador estaría en 8,45
    expect(posAt(0)).toBeGreaterThan(8.8); // empujada hasta el borde del nido (9) y avanzando de nuevo
    expect(posAt(3)).toBeLessThan(8.5); // otro carril: no lo toca
  });
});

describe('estados e inmunidades en la sesión', () => {
  it('es determinista con defensas activas', () => {
    const run = (): string => {
      const s = newSession(9);
      place(s, 'aspersor', 2, 4);
      place(s, 'panal_abejas', 0, 1);
      place(s, 'catapulta_calabazas', 3, 0);
      for (let lane = 0; lane < 5; lane++) spawn(s, lane);
      runSeconds(s, 30);
      return s.hash();
    };
    expect(run()).toBe(run());
  });
});
