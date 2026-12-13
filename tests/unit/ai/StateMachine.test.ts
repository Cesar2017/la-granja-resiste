import { describe, expect, it } from 'vitest';
import { StateMachine, type StateDef } from '../../../src/engine/ai';

interface Ctx {
  log: string[];
  walked: number;
}

const states = (): Record<string, StateDef<Ctx>> => ({
  walking: {
    enter: (c) => c.log.push('+walking'),
    exit: (c) => c.log.push('-walking'),
    update: (c, dt) => {
      c.walked += dt;
      if (c.walked >= 1) return 'attacking';
    },
  },
  attacking: { priority: 1, enter: (c) => c.log.push('+attacking'), exit: (c) => c.log.push('-attacking') },
  stunned: { priority: 3, enter: (c) => c.log.push('+stunned'), exit: (c) => c.log.push('-stunned') },
  dying: { priority: 5, enter: (c) => c.log.push('+dying') },
});

const make = (): { fsm: StateMachine<Ctx>; ctx: Ctx } => {
  const ctx: Ctx = { log: [], walked: 0 };
  return { fsm: new StateMachine(states(), 'walking', ctx), ctx };
};

describe('StateMachine', () => {
  it('entra en el estado inicial y lo informa', () => {
    const { fsm, ctx } = make();
    expect(fsm.state).toBe('walking');
    expect(ctx.log).toEqual(['+walking']);
  });

  it('rechaza un estado inicial desconocido', () => {
    expect(() => new StateMachine(states(), 'volando', { log: [], walked: 0 })).toThrow(/volando/);
  });

  it('un manejador cambia de estado devolviendo el siguiente (salida voluntaria)', () => {
    const { fsm, ctx } = make();
    for (let i = 0; i < 59; i++) fsm.update(1 / 60);
    expect(fsm.state).toBe('walking');
    fsm.update(1 / 60);
    fsm.update(1 / 60);
    expect(fsm.state).toBe('attacking');
    expect(ctx.log).toEqual(['+walking', '-walking', '+attacking']);
  });

  it('timeInState cuenta desde la entrada y se reinicia al cambiar', () => {
    const { fsm } = make();
    fsm.update(0.25);
    fsm.update(0.25);
    expect(fsm.timeInState).toBeCloseTo(0.5, 9);
    fsm.request('attacking');
    expect(fsm.timeInState).toBe(0);
  });

  it('request con prioridad igual o mayor se acepta; con menor se rechaza', () => {
    const { fsm } = make();
    expect(fsm.request('attacking')).toBe(true);
    expect(fsm.request('walking')).toBe(false); // 0 < 1
    expect(fsm.request('stunned')).toBe(true);
    expect(fsm.request('attacking')).toBe(false);
    expect(fsm.request('dying')).toBe(true);
    expect(fsm.request('stunned')).toBe(false); // Dying > Stunned
  });

  it('pedir el estado actual no hace nada ni repite enter/exit', () => {
    const { fsm, ctx } = make();
    expect(fsm.request('walking')).toBe(false);
    expect(ctx.log).toEqual(['+walking']);
  });

  it('request de un estado desconocido lanza', () => {
    const { fsm } = make();
    expect(() => fsm.request('nada')).toThrow(/nada/);
  });

  it('un estado devuelto por update que no existe lanza', () => {
    const fsm = new StateMachine<Ctx>({ a: { update: () => 'b' } }, 'a', { log: [], walked: 0 });
    expect(() => fsm.update(1)).toThrow(/b/);
  });

  it('onChange notifica de → a, también en peticiones externas', () => {
    const { fsm } = make();
    const seen: string[] = [];
    fsm.onChange((from, to) => seen.push(`${from}>${to}`));
    fsm.request('stunned');
    fsm.request('dying');
    expect(seen).toEqual(['walking>stunned', 'stunned>dying']);
  });

  it('una salida voluntaria es válida aunque baje de prioridad (el aturdimiento termina)', () => {
    const ctx: Ctx = { log: [], walked: 0 };
    const fsm = new StateMachine<Ctx>(
      { walking: {}, stunned: { priority: 3, update: (c, dt) => ((c.walked += dt) >= 0.5 ? 'walking' : undefined) } },
      'walking',
      ctx,
    );
    fsm.request('stunned');
    fsm.update(0.3);
    expect(fsm.state).toBe('stunned');
    fsm.update(0.3);
    expect(fsm.state).toBe('walking');
  });
});
