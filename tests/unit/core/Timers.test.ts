import { describe, expect, it } from 'vitest';
import { Timers } from '../../../src/engine/core/Timers';

const DT = 1 / 60;

function tick(t: Timers, seconds: number): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) t.update(DT);
}

describe('Timers', () => {
  it('after dispara una sola vez a su tiempo', () => {
    const t = new Timers();
    let n = 0;
    t.after(2, () => n++);
    tick(t, 1.9);
    expect(n).toBe(0);
    tick(t, 0.2);
    expect(n).toBe(1);
    tick(t, 5);
    expect(n).toBe(1);
    expect(t.size).toBe(0);
  });

  it('every dispara periódicamente: 8 s de molino en 40 s = 5 veces', () => {
    const t = new Timers();
    let n = 0;
    t.every(8, () => n++);
    tick(t, 40.05);
    expect(n).toBe(5);
  });

  it('cancel evita el disparo', () => {
    const t = new Timers();
    let n = 0;
    const id = t.after(1, () => n++);
    t.cancel(id);
    tick(t, 2);
    expect(n).toBe(0);
  });

  it('un callback puede cancelarse a sí mismo y a otros', () => {
    const t = new Timers();
    let a = 0;
    let b = 0;
    const idB = t.after(2, () => b++);
    const idA = t.every(0.5, () => {
      a++;
      if (a === 2) {
        t.cancel(idA);
        t.cancel(idB);
      }
    });
    tick(t, 5);
    expect(a).toBe(2);
    expect(b).toBe(0);
  });

  it('every rechaza intervalos no positivos', () => {
    expect(() => new Timers().every(0, () => {})).toThrow();
  });

  it('un timer creado dentro de un callback no corre en la misma pasada', () => {
    const t = new Timers();
    let inner = 0;
    t.after(0, () => t.after(0, () => inner++));
    t.update(DT);
    expect(inner).toBe(0);
    t.update(DT);
    expect(inner).toBe(1);
  });
});
