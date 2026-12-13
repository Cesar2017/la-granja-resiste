import { describe, expect, it } from 'vitest';
import { loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { MatchSession } from '../../../src/game/session';

const content = loadContent(rawContent);
const newSession = (seed = 1): MatchSession => new MatchSession({ content, seed, startGrains: 100_000 });
const at = (row: number, col: number): { row: number; col: number } => ({ row, col });
const place = (s: MatchSession, defId: string, row: number, col: number): void => s.enqueue({ type: 'place', defId, cell: at(row, col) });
const spawn = (s: MatchSession, lane: number): void => s.enqueue({ type: 'debug', op: { op: 'spawnAnt', antId: 'obrera', lane } });
const runSeconds = (s: MatchSession, sec: number): void => {
  const ticks = Math.round(sec / s.clock.fixedDt);
  for (let i = 0; i < ticks; i++) s.step();
};

/** Avanza hasta que se cumpla la condición (máximo `maxSec`); devuelve si se cumplió. */
function runUntil(s: MatchSession, done: () => boolean, maxSec = 60): boolean {
  for (let i = 0; i < Math.round(maxSec / s.clock.fixedDt); i++) {
    s.step();
    if (done()) return true;
  }
  return false;
}

describe('combate: hormigas contra defensas', () => {
  it('la obrera muerde el fardo hasta que cae, y el fardo libera su casilla', () => {
    const s = newSession();
    const destroyed: string[] = [];
    s.events.on('defense/destroyed', (e) => destroyed.push(e.defId));
    place(s, 'fardo_paja', 2, 4);
    spawn(s, 2);
    runSeconds(s, 20);
    const hp = s.defenseSnapshot()[0]?.hp ?? 0;
    expect(hp).toBeLessThan(600); // ya ha recibido mordiscos
    expect(destroyed).toEqual([]);
    runSeconds(s, 80);
    expect(destroyed).toEqual(['fardo_paja']);
    expect(s.ctx.grid.occupant(at(2, 4))).toBeNull();
    expect(s.defenseSnapshot()).toEqual([]);
  });

  it('retirar el fardo a mano no cuenta como destrucción', () => {
    const s = newSession();
    const destroyed: string[] = [];
    s.events.on('defense/destroyed', (e) => destroyed.push(e.defId));
    place(s, 'fardo_paja', 2, 4);
    s.step();
    s.enqueue({ type: 'remove', cell: at(2, 4) });
    s.step();
    expect(destroyed).toEqual([]);
  });

  it('una hormiga que sigue su camino sin defensas no recibe ni inflige daño', () => {
    const s = newSession();
    const dealt: number[] = [];
    s.events.on('damage/dealt', (e) => dealt.push(e.amount));
    spawn(s, 1);
    runSeconds(s, 5);
    expect(dealt).toEqual([]);
  });
});

describe('combate: la gallina', () => {
  it('se come una obrera de un picotazo y la hormiga suelta una miga', () => {
    const s = newSession();
    const died: string[] = [];
    const crumbs: number[] = [];
    s.events.on('ant/died', (e) => died.push(e.typeId));
    s.events.on('crumb/dropped', (e) => crumbs.push(e.value));
    place(s, 'gallina', 0, 3);
    spawn(s, 0);
    expect(runUntil(s, () => died.length > 0)).toBe(true);
    expect(died).toEqual(['obrera']);
    expect(crumbs).toHaveLength(1);
    expect(s.ctx.world.query('pickup')).toHaveLength(1);
  });

  it('la miga caduca tras su tiempo de vida y no queda ninguna entidad', () => {
    const s = newSession();
    const expired: number[] = [];
    s.events.on('crumb/expired', (e) => expired.push(e.id));
    place(s, 'gallina', 0, 3);
    spawn(s, 0);
    expect(runUntil(s, () => s.ctx.world.query('pickup').length > 0)).toBe(true);
    runSeconds(s, 10); // crumbTtl = 8 s
    expect(expired).toHaveLength(1);
    expect(s.ctx.world.query('pickup')).toHaveLength(0);
  });

  it('no pica a una hormiga de otro carril', () => {
    const s = newSession();
    const died: number[] = [];
    s.events.on('ant/died', (e) => died.push(e.id));
    place(s, 'gallina', 0, 3);
    spawn(s, 4);
    runSeconds(s, 40);
    expect(died).toEqual([]);
  });

  it('la que llega al granero no suelta miga', () => {
    const s = newSession();
    spawn(s, 2);
    runSeconds(s, 40);
    expect(s.ctx.world.query('pickup')).toHaveLength(0);
  });
});

describe('combate: determinismo', () => {
  const run = (): string => {
    const s = newSession(5);
    place(s, 'gallina', 0, 4);
    place(s, 'fardo_paja', 3, 5);
    for (let lane = 0; lane < 5; lane++) spawn(s, lane);
    runSeconds(s, 30);
    return s.hash();
  };
  it('misma semilla y mismos comandos dan el mismo estado', () => {
    expect(run()).toBe(run());
  });
});
