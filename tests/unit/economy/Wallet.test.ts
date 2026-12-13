import { describe, expect, it } from 'vitest';
import { Wallet } from '../../../src/engine/economy';

describe('Wallet', () => {
  it('trySpend nunca deja saldo negativo y no toca nada si no alcanza', () => {
    const log: string[] = [];
    const w = new Wallet(30, (g, d, r) => log.push(`${g}/${d}/${r}`));
    expect(w.trySpend(50, 'x')).toBe(false);
    expect(w.grains).toBe(30);
    expect(log).toEqual([]);
    expect(w.trySpend(30, 'fardo')).toBe(true);
    expect(w.grains).toBe(0);
    expect(w.trySpend(1, 'x')).toBe(false);
    expect(w.grains).toBe(0);
    expect(log).toEqual(['0/-30/fardo']);
  });

  it('rechaza cantidades inválidas', () => {
    const w = new Wallet(10);
    expect(w.trySpend(-5, 'x')).toBe(false);
    expect(w.trySpend(Number.NaN, 'x')).toBe(false);
    w.add(-3, 'x');
    w.add(Number.POSITIVE_INFINITY, 'x');
    expect(w.grains).toBe(10);
  });

  it('add suma y avisa; gastar 0 es válido y no avisa', () => {
    const log: number[] = [];
    const w = new Wallet(0, (_g, d) => log.push(d));
    w.add(5, 'miga');
    expect(w.trySpend(0, 'nada')).toBe(true);
    expect(w.grains).toBe(5);
    expect(log).toEqual([5]);
  });

  it('take (robo) se limita a lo disponible', () => {
    const w = new Wallet(20);
    expect(w.take(25, 'ladrona')).toBe(20);
    expect(w.grains).toBe(0);
    expect(w.take(5, 'ladrona')).toBe(0);
  });
});
