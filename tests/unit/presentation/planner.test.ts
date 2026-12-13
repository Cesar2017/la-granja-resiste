import { describe, expect, it } from 'vitest';
import { PheromoneField } from '../../../src/game/pheromones';
import { TACTICAL_ORIGIN_X, createTopDownProjection } from '../../../src/presentation/projection/topDownLayout';
import { createBoardProjection, BASE_WIDTH } from '../../../src/presentation/projection/boardLayout';
import { cellHeat, heatColor } from '../../../src/presentation/views/PheromoneHeatmap';

describe('Plano del granjero', () => {
  it('la proyección cenital tiene casillas cuadradas y vive lejos de la cámara principal', () => {
    const top = createTopDownProjection(5, 9);
    const r = top.cellRect({ row: 0, col: 0 });
    expect(r.width).toBe(r.height);
    expect(top.boardRect.x).toBeGreaterThanOrEqual(TACTICAL_ORIGIN_X);
    expect(top.boardRect.x + top.boardRect.width).toBeLessThanOrEqual(TACTICAL_ORIGIN_X + BASE_WIDTH);
    const lateral = createBoardProjection(5, 9);
    expect(lateral.boardRect.x + lateral.boardRect.width).toBeLessThan(TACTICAL_ORIGIN_X);
  });

  it('el granero sigue a la izquierda y las casillas se resuelven de ida y vuelta', () => {
    const top = createTopDownProjection(5, 9);
    expect(top.cellToScreen({ row: 2, col: 0 }).x).toBeLessThan(top.cellToScreen({ row: 2, col: 8 }).x);
    const p = top.cellToScreen({ row: 3, col: 4 });
    expect(top.screenToCell(p.x, p.y)).toEqual({ row: 3, col: 4 });
  });

  it('la intensidad de una casilla es lo más fuerte que sale de ella, entre 0 y 1', () => {
    const f = new PheromoneField(5, 9);
    expect(cellHeat(f, { row: 2, col: 4 })).toBe(0);
    f.raise({ row: 2, col: 4 }, 'W', 0.4);
    f.raise({ row: 2, col: 4 }, 'NW', 5);
    expect(cellHeat(f, { row: 2, col: 4 })).toBe(1);
  });

  it('el color pasa de verde apagado a amarillo y a rojo', () => {
    const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    const [r0, g0] = rgb(heatColor(0));
    const [r5, g5] = rgb(heatColor(0.5));
    const [r1, g1] = rgb(heatColor(1));
    expect(g0).toBeGreaterThan(r0); // verde
    expect(r5).toBeGreaterThan(200); // amarillo
    expect(g5).toBeGreaterThan(180);
    expect(r1).toBeGreaterThan(g1 + 100); // rojo
    expect(heatColor(-3)).toBe(heatColor(0));
    expect(heatColor(9)).toBe(heatColor(1));
  });
});
