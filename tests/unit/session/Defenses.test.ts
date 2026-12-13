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

function rejections(s: MatchSession): string[] {
  const out: string[] = [];
  s.events.on('placement/rejected', (e) => out.push(e.reason));
  return out;
}

/** Carril por el que llega cada hormiga al granero. */
function trackArrivals(s: MatchSession): number[] {
  const lastLane = new Map<number, number>();
  const arrivals: number[] = [];
  s.events.on('ant/spawned', (e) => lastLane.set(e.id, e.lane));
  s.events.on('ant/laneChanging', (e) => lastLane.set(e.id, e.to));
  s.events.on('ant/reachedGranary', (e) => arrivals.push(lastLane.get(e.id) ?? -1));
  return arrivals;
}

describe('colocación y retirada', () => {
  it('colocar ocupa la casilla, crea la entidad y avisa', () => {
    const s = newSession();
    const placed: string[] = [];
    s.events.on('defense/placed', (e) => placed.push(`${e.defId}@${e.cell.row},${e.cell.col}`));
    place(s, 'fardo_paja', 2, 4);
    s.step();
    expect(placed).toEqual(['fardo_paja@2,4']);
    expect(s.ctx.grid.occupant(at(2, 4))).not.toBeNull();
    expect(s.defenseSnapshot()).toMatchObject([{ defId: 'fardo_paja', row: 2, col: 4, hp: 600, maxHp: 600 }]);
  });

  it('el comando se valida otra vez en el tick: dos en la misma casilla, el segundo falla', () => {
    const s = newSession();
    const rej = rejections(s);
    place(s, 'fardo_paja', 1, 1);
    place(s, 'gallina', 1, 1);
    s.step();
    expect(rej).toEqual(['occupied']);
    expect(s.defenseSnapshot().map((d) => d.defId)).toEqual(['fardo_paja']);
  });

  it('rechaza piedra, surco sin cultivo y casillas fuera del tablero, con su motivo', () => {
    const s = newSession();
    s.ctx.grid.setTerrain(at(0, 0), 'piedra');
    s.ctx.grid.setTerrain(at(0, 1), 'surco');
    const rej = rejections(s);
    place(s, 'fardo_paja', 0, 0);
    place(s, 'fardo_paja', 0, 1);
    place(s, 'fardo_paja', 5, 0);
    place(s, 'fardo_paja', 0, 9);
    s.step();
    expect(rej).toEqual(['terrain_forbidden', 'needs_tag', 'out_of_bounds', 'out_of_bounds']);
    expect(s.defenseSnapshot()).toHaveLength(0);
  });

  it('canPlace da el mismo veredicto sin modificar nada', () => {
    const s = newSession();
    expect(s.canPlace('gallina', at(2, 2))).toEqual({ ok: true });
    place(s, 'gallina', 2, 2);
    s.step();
    expect(s.canPlace('gallina', at(2, 2))).toEqual({ ok: false, reason: 'occupied' });
    expect(s.defenseSnapshot()).toHaveLength(1);
  });

  it('retirar libera la casilla y avisa; en una casilla vacía no hace nada', () => {
    const s = newSession();
    const removed: string[] = [];
    s.events.on('defense/removed', (e) => removed.push(`${e.defId}@${e.cell.row},${e.cell.col}`));
    place(s, 'fardo_paja', 3, 3);
    s.step();
    s.enqueue({ type: 'remove', cell: at(3, 3) });
    s.enqueue({ type: 'remove', cell: at(0, 0) });
    s.step();
    expect(removed).toEqual(['fardo_paja@3,3']);
    expect(s.ctx.grid.occupant(at(3, 3))).toBeNull();
    expect(s.defenseSnapshot()).toHaveLength(0);
    place(s, 'gallina', 3, 3);
    s.step();
    expect(s.defenseSnapshot().map((d) => d.defId)).toEqual(['gallina']);
  });
});

describe('muros y bloqueo', () => {
  it('un fardo detiene a la hormiga en el punto de contacto y se queda en estado attacking', () => {
    const s = newSession();
    place(s, 'fardo_paja', 2, 4);
    spawn(s, 2);
    runSeconds(s, 25);
    const ant = s.snapshot().ants[0];
    expect(ant?.state).toBe('attacking');
    const offset = s.ctx.balance.lanes.contactOffset;
    // El contacto (x − offset) llega al borde derecho de la casilla 4 (x = 5): la hormiga queda en x ≈ 5 + offset.
    expect(ant?.x).toBeGreaterThan(5 + offset - 0.01);
    expect(ant?.x).toBeLessThan(5 + offset + 0.01);
    const x0 = ant?.x ?? 0;
    runSeconds(s, 5);
    expect(s.snapshot().ants[0]?.x).toBeCloseTo(x0, 9);
  });

  it('al retirar el muro la hormiga reanuda la marcha y llega al granero', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    place(s, 'fardo_paja', 2, 4);
    spawn(s, 2);
    runSeconds(s, 25);
    expect(s.snapshot().ants[0]?.state).toBe('attacking');
    s.enqueue({ type: 'remove', cell: at(2, 4) });
    s.step();
    s.step();
    expect(s.snapshot().ants[0]?.state).toBe('walking');
    runSeconds(s, 30);
    expect(arrivals).toEqual([2]);
  });

  it('no afecta a los demás carriles', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    place(s, 'fardo_paja', 2, 4);
    spawn(s, 1);
    runSeconds(s, 45);
    expect(arrivals).toEqual([1]);
  });

  it('la gallina bloquea y pica antes de que la hormiga llegue al contacto', () => {
    const s = newSession();
    place(s, 'gallina', 0, 6);
    spawn(s, 0);
    runSeconds(s, 20);
    expect(s.snapshot().ants).toHaveLength(0);
    expect(s.defenseSnapshot()[0]?.hp).toBe(300);
  });

  it('la tiza no bloquea', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    place(s, 'linea_tiza', 4, 7);
    spawn(s, 4);
    runSeconds(s, 45);
    expect(arrivals).toHaveLength(1);
  });
});

describe('molino', () => {
  it('produce 25 cada 8 s (sin economía todavía: solo avisa)', () => {
    const s = newSession();
    const produced: number[] = [];
    s.events.on('defense/produced', (e) => produced.push(e.amount));
    place(s, 'molino_viento', 4, 0);
    runSeconds(s, 7.9);
    expect(produced).toEqual([]);
    runSeconds(s, 0.2);
    expect(produced).toEqual([25]);
    runSeconds(s, 8);
    expect(produced).toEqual([25, 25]);
  });

  it('retirarlo detiene la producción', () => {
    const s = newSession();
    const produced: number[] = [];
    s.events.on('defense/produced', (e) => produced.push(e.amount));
    place(s, 'molino_viento', 4, 0);
    runSeconds(s, 5);
    s.enqueue({ type: 'remove', cell: at(4, 0) });
    runSeconds(s, 20);
    expect(produced).toEqual([]);
  });
});

describe('línea de tiza', () => {
  it('desvía la columna al carril vecino de arriba', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    place(s, 'linea_tiza', 2, 5);
    for (let i = 0; i < 5; i++) spawn(s, 2);
    runSeconds(s, 50);
    expect(arrivals).toHaveLength(5);
    expect(arrivals.every((l) => l === 1)).toBe(true);
  });

  it('en el carril de arriba del todo desvía hacia abajo', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    place(s, 'linea_tiza', 0, 5);
    spawn(s, 0);
    runSeconds(s, 45);
    expect(arrivals).toEqual([1]);
  });

  it('en la columna del granero no desvía (llegada recta)', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    place(s, 'linea_tiza', 2, 0);
    spawn(s, 2);
    runSeconds(s, 45);
    expect(arrivals).toEqual([2]);
  });

  it('borra la feromona de su casilla (también la que ya había) y no deja que se deposite', () => {
    const s = newSession();
    s.ctx.field.deposit(at(2, 5), 'SW', 1, 'level');
    s.ctx.field.deposit(at(2, 6), 'W', 1, 'level');
    place(s, 'linea_tiza', 2, 5);
    s.step();
    expect(s.ctx.field.get(at(2, 5), 'SW')).toBe(0);
    expect(s.ctx.field.get(at(2, 6), 'W')).toBeGreaterThan(0.9); // las vecinas no se tocan
    spawn(s, 2);
    runSeconds(s, 25); // la obrera cruza el centro de la casilla 5 (x = 5.5) hacia el tick ~20 s
    for (const d of ['W', 'NW', 'SW'] as const) expect(s.ctx.field.get(at(2, 5), d), d).toBe(0);
  });

  it('retirarla vuelve a permitir el depósito y el desvío desaparece', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    place(s, 'linea_tiza', 2, 5);
    s.step();
    s.enqueue({ type: 'remove', cell: at(2, 5) });
    s.step();
    expect(s.ctx.field.isDepositBlocked(at(2, 5))).toBe(false);
    spawn(s, 2);
    runSeconds(s, 45);
    expect(arrivals).toEqual([2]);
  });

  it('la tiza gana a un rastro que mandaba al otro lado', () => {
    const s = newSession();
    const arrivals = trackArrivals(s);
    s.ctx.field.deposit(at(3, 6), 'SW', 1, 'level'); // el rastro baja al carril 4 antes de llegar a la tiza
    place(s, 'linea_tiza', 2, 5);
    spawn(s, 2);
    runSeconds(s, 50);
    expect(arrivals).toEqual([1]);
  });
});

describe('determinismo con defensas', () => {
  const scenario = (s: MatchSession): void => {
    place(s, 'molino_viento', 4, 0);
    place(s, 'fardo_paja', 1, 4);
    place(s, 'linea_tiza', 3, 6);
    s.enqueue({ type: 'debug', op: { op: 'authorTrail', fromLane: 3, crossLanes: 2 } });
    for (let i = 0; i < 12; i++) spawn(s, i % 5);
  };

  it('misma semilla y mismos comandos → mismo hash a los 60 s', () => {
    const a = newSession(11);
    const b = newSession(11);
    scenario(a);
    scenario(b);
    runSeconds(a, 60);
    runSeconds(b, 60);
    expect(a.hash()).toBe(b.hash());
  });

  it('una defensa más cambia el hash', () => {
    const a = newSession(11);
    const b = newSession(11);
    scenario(a);
    scenario(b);
    place(b, 'gallina', 0, 0);
    runSeconds(a, 10);
    runSeconds(b, 10);
    expect(a.hash()).not.toBe(b.hash());
  });

  it('200 obreras con defensas siguen costando ≤ 2 ms por tick', () => {
    const s = newSession(3);
    for (let r = 0; r < 5; r++) place(s, 'fardo_paja', r, 1);
    place(s, 'linea_tiza', 2, 6);
    place(s, 'molino_viento', 4, 0);
    for (let i = 0; i < 200; i++) spawn(s, i % 5);
    s.step();
    const ticks = 300;
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) s.step();
    expect((performance.now() - t0) / ticks).toBeLessThanOrEqual(2);
  });
});
