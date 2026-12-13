import { describe, expect, it } from 'vitest';
import { EVAPORATED, PheromoneField } from '../../../src/game/pheromones';

const c = (row: number, col: number) => ({ row, col });

describe('PheromoneField', () => {
  it('empieza vacío y fuera del tablero siempre es 0', () => {
    const f = new PheromoneField(5, 9);
    expect(f.total()).toBe(0);
    expect(f.get(c(-1, 0), 'W')).toBe(0);
    expect(f.get(c(0, 9), 'W')).toBe(0);
    expect(f.deposit(c(5, 0), 'W', 0.5, 'worker')).toBe(false);
  });

  it('deposit suma por canal y satura a 1', () => {
    const f = new PheromoneField(5, 9);
    f.deposit(c(2, 4), 'W', 0.35, 'worker');
    f.deposit(c(2, 4), 'W', 0.35, 'worker');
    expect(f.get(c(2, 4), 'W')).toBeCloseTo(0.7, 6);
    f.deposit(c(2, 4), 'W', 0.9, 'worker');
    expect(f.get(c(2, 4), 'W')).toBe(1);
    expect(f.get(c(2, 4), 'NW')).toBe(0); // los canales son independientes
    expect(f.get(c(2, 3), 'W')).toBe(0);
  });

  it('un depósito no positivo no hace nada', () => {
    const f = new PheromoneField(5, 9);
    expect(f.deposit(c(0, 0), 'W', 0, 'worker')).toBe(false);
    expect(f.deposit(c(0, 0), 'W', -1, 'worker')).toBe(false);
    expect(f.version).toBe(0);
  });

  it('la casilla con depósito bloqueado (tiza) rechaza deposit pero admite raise de diseño', () => {
    const f = new PheromoneField(5, 9);
    f.setBlockedDeposit(c(1, 1), true);
    expect(f.isDepositBlocked(c(1, 1))).toBe(true);
    expect(f.deposit(c(1, 1), 'W', 0.5, 'worker')).toBe(false);
    expect(f.get(c(1, 1), 'W')).toBe(0);
    f.raise(c(1, 1), 'W', 0.6);
    expect(f.get(c(1, 1), 'W')).toBeCloseTo(0.6, 6);
    f.setBlockedDeposit(c(1, 1), false);
    expect(f.deposit(c(1, 1), 'W', 0.1, 'worker')).toBe(true);
  });

  it('raise toma el máximo y nunca baja la intensidad', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(0, 0), 'SW', 0.8);
    f.raise(c(0, 0), 'SW', 0.3);
    expect(f.get(c(0, 0), 'SW')).toBeCloseTo(0.8, 6);
  });

  it('la evaporación cumple la semivida (±1 %) con ticks de 1/60 s', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(2, 2), 'W', 1);
    const halfLife = 12;
    for (let i = 0; i < halfLife * 60; i++) f.decay(1 / 60, halfLife);
    expect(f.get(c(2, 2), 'W')).toBeGreaterThan(0.5 * 0.99);
    expect(f.get(c(2, 2), 'W')).toBeLessThan(0.5 * 1.01);
    for (let i = 0; i < halfLife * 60; i++) f.decay(1 / 60, halfLife);
    expect(f.get(c(2, 2), 'W')).toBeGreaterThan(0.25 * 0.99);
    expect(f.get(c(2, 2), 'W')).toBeLessThan(0.25 * 1.01);
  });

  it('la evaporación no depende del tamaño del paso (1 paso de 6 s ≈ 360 de 1/60)', () => {
    const a = new PheromoneField(5, 9);
    const b = new PheromoneField(5, 9);
    a.raise(c(0, 0), 'W', 1);
    b.raise(c(0, 0), 'W', 1);
    a.decay(6, 12);
    for (let i = 0; i < 360; i++) b.decay(1 / 60, 12);
    expect(a.get(c(0, 0), 'W')).toBeCloseTo(b.get(c(0, 0), 'W'), 4);
  });

  it('lo que cae bajo el umbral se evapora del todo y la casilla se marca sucia', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(0, 0), 'W', EVAPORATED * 1.5);
    f.clearDirty();
    f.decay(12, 12);
    expect(f.get(c(0, 0), 'W')).toBe(0);
    expect(f.dirty().has(f.cellIndex(c(0, 0)))).toBe(true);
  });

  it('decay ignora dt ≤ 0 o halfLife ≤ 0', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(0, 0), 'W', 1);
    f.decay(0, 12);
    f.decay(1, 0);
    expect(f.get(c(0, 0), 'W')).toBe(1);
  });

  it('erase borra los tres canales de las casillas dadas y cuenta las que tenían rastro', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(1, 1), 'W', 1);
    f.raise(c(1, 1), 'NW', 1);
    f.raise(c(1, 2), 'SW', 1);
    const n = f.erase([c(1, 1), c(0, 0), c(9, 9)], 'sprinkler');
    expect(n).toBe(1);
    expect(f.get(c(1, 1), 'W')).toBe(0);
    expect(f.get(c(1, 1), 'NW')).toBe(0);
    expect(f.get(c(1, 2), 'SW')).toBe(1);
  });

  it('eraseAll vacía el campo (humo del fogón)', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(0, 0), 'W', 1);
    f.raise(c(4, 8), 'SW', 1);
    expect(f.eraseAll('smoke')).toBe(2);
    expect(f.total()).toBe(0);
  });

  it('dirty y version informan de los cambios; clearDirty los reinicia', () => {
    const f = new PheromoneField(5, 9);
    expect(f.version).toBe(0);
    f.deposit(c(2, 3), 'W', 0.3, 'worker');
    expect(f.version).toBeGreaterThan(0);
    expect([...f.dirty()]).toEqual([f.cellIndex(c(2, 3))]);
    expect(f.cellOfIndex(f.cellIndex(c(2, 3)))).toEqual(c(2, 3));
    f.clearDirty();
    expect(f.dirty().size).toBe(0);
  });

  it('un cambio de intensidad pequeño por la evaporación no marca suciedad; uno acumulado apreciable sí', () => {
    const f = new PheromoneField(5, 9);
    f.raise(c(0, 0), 'W', 1);
    f.clearDirty();
    f.decay(1 / 60, 12); // −0,6 %
    expect(f.dirty().size).toBe(0);
    for (let i = 0; i < 60; i++) f.decay(1 / 60, 12); // acumulado > 2 %
    expect(f.dirty().size).toBe(1);
  });

  it('snapshot es una copia independiente', () => {
    const f = new PheromoneField(2, 2);
    f.raise(c(0, 0), 'W', 1);
    const s = f.snapshot();
    f.eraseAll('debug');
    expect(s[0]).toBe(1);
  });
});
