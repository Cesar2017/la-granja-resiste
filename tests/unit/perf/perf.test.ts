import { describe, expect, it } from 'vitest';
import { FrameStats, FxBudget, Profiler } from '../../../src/engine/perf';

describe('Profiler', () => {
  it('acumula por sistema y ordena de más a menos costoso', () => {
    let t = 0;
    const p = new Profiler(() => t);
    p.measure('a', () => { t += 2; });
    p.measure('b', () => { t += 5; });
    p.measure('a', () => { t += 4; });
    const [first, second] = p.snapshot();
    expect(first).toMatchObject({ id: 'a', totalMs: 6, maxMs: 4, calls: 2, avgMs: 3 });
    expect(second).toMatchObject({ id: 'b', totalMs: 5 });
    p.reset();
    expect(p.snapshot()).toEqual([]);
  });

  it('measure devuelve el resultado y apunta el tiempo aunque lance', () => {
    let t = 0;
    const p = new Profiler(() => t);
    expect(p.measure('x', () => 7)).toBe(7);
    expect(() => p.measure('y', () => { t += 1; throw new Error('boom'); })).toThrow('boom');
    expect(p.snapshot().find((s) => s.id === 'y')?.calls).toBe(1);
  });
});

describe('FrameStats', () => {
  it('media, p95 y FPS', () => {
    const f = new FrameStats(100);
    for (let i = 1; i <= 100; i++) f.push(i); // 1..100 ms
    expect(f.avg()).toBeCloseTo(50.5);
    expect(f.p95()).toBe(95);
    expect(f.fps()).toBeCloseTo(1000 / 50.5);
  });

  it('es un anillo: solo cuentan los últimos `capacity`', () => {
    const f = new FrameStats(10);
    for (let i = 0; i < 10; i++) f.push(100);
    for (let i = 0; i < 10; i++) f.push(10);
    expect(f.samples).toBe(10);
    expect(f.avg()).toBe(10);
    expect(f.p95()).toBe(10);
  });

  it('sin muestras todo es 0', () => {
    const f = new FrameStats();
    expect([f.avg(), f.p95(), f.fps()]).toEqual([0, 0, 0]);
  });
});

describe('FxBudget', () => {
  it('baja de nivel tras mantener un p95 alto y sube con histéresis al recuperarse', () => {
    const b = new FxBudget({ degradeAboveMs: 20, recoverBelowMs: 15, holdSeconds: 1 });
    expect(b.scale).toBe(1);
    for (let i = 0; i < 59; i++) b.update(30, 1 / 60);
    expect(b.scale).toBe(1); // aún no ha pasado 1 s
    b.update(30, 1 / 60);
    expect(b.scale).toBe(0.6);
    for (let i = 0; i < 600; i++) b.update(30, 1 / 60);
    expect(b.scale).toBe(0.1); // el mínimo
    for (let i = 0; i < 100; i++) b.update(17, 1 / 60); // entre 15 y 20: no cambia
    expect(b.scale).toBe(0.1);
    for (let i = 0; i < 600; i++) b.update(10, 1 / 60);
    expect(b.scale).toBe(1);
  });

  it('un pico aislado no cambia nada (el contador se reinicia)', () => {
    const b = new FxBudget({ degradeAboveMs: 20, recoverBelowMs: 15, holdSeconds: 1 });
    for (let i = 0; i < 50; i++) b.update(30, 1 / 60);
    b.update(17, 1 / 60);
    for (let i = 0; i < 50; i++) b.update(30, 1 / 60);
    expect(b.scale).toBe(1);
  });

  it('limit respeta la escala y nunca da 0 si hay base', () => {
    const b = new FxBudget({ degradeAboveMs: 1, recoverBelowMs: 0, holdSeconds: 0 });
    expect(b.limit(40)).toBe(40);
    for (let i = 0; i < 3; i++) b.update(99, 1);
    expect(b.limit(40)).toBe(4);
    expect(b.limit(3)).toBe(1);
    expect(b.limit(0)).toBe(0);
  });
});
