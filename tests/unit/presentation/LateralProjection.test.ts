import { describe, expect, it } from 'vitest';
import { BASE_HEIGHT, BASE_WIDTH, createBoardProjection } from '../../../src/presentation/projection/boardLayout';
import { LateralProjection } from '../../../src/presentation/projection/LateralProjection';

const proj = createBoardProjection(5, 9);

describe('LateralProjection', () => {
  it('screenToCell(cellToScreen(c)) = c para las 45 casillas', () => {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        const p = proj.cellToScreen({ row, col });
        expect(proj.screenToCell(p.x, p.y)).toEqual({ row, col });
      }
    }
  });

  it('las esquinas de cada casilla pertenecen a esa casilla (izq/arriba incluidas, der/abajo excluidas)', () => {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        const r = proj.cellRect({ row, col });
        expect(proj.screenToCell(r.x, r.y)).toEqual({ row, col });
        expect(proj.screenToCell(r.x + r.width - 0.001, r.y + r.height - 0.001)).toEqual({ row, col });
      }
    }
  });

  it('fuera del tablero devuelve null', () => {
    const b = proj.boardRect;
    expect(proj.screenToCell(b.x - 1, b.y + 10)).toBeNull();
    expect(proj.screenToCell(b.x + 10, b.y - 1)).toBeNull();
    expect(proj.screenToCell(b.x + b.width, b.y + 10)).toBeNull();
    expect(proj.screenToCell(b.x + 10, b.y + b.height)).toBeNull();
    expect(proj.screenToCell(0, 0)).toBeNull();
  });

  it('worldToScreen y screenToWorld son inversas (carril y x fraccionarios)', () => {
    for (const [lane, x] of [[0, 0], [2, 4.5], [4, 9], [1.37, 6.02], [3.5, 0.25]] as const) {
      const p = proj.worldToScreen({ lane, x });
      const w = proj.screenToWorld(p.x, p.y);
      expect(w.lane).toBeCloseTo(lane, 9);
      expect(w.x).toBeCloseTo(x, 9);
    }
  });

  it('coherencia lógica/visual: el centro del carril k con x = col + 0.5 cae en el centro de la casilla (k, col)', () => {
    const w = proj.worldToScreen({ lane: 3, x: 6.5 });
    const c = proj.cellToScreen({ row: 3, col: 6 });
    expect(w.x).toBeCloseTo(c.x, 9);
    expect(w.y).toBeCloseTo(c.y, 9);
  });

  it('el granero (x = 0) queda a la izquierda y el nido (x = cols) a la derecha', () => {
    const left = proj.worldToScreen({ lane: 0, x: 0 }).x;
    const right = proj.worldToScreen({ lane: 0, x: 9 }).x;
    expect(left).toBeLessThan(right);
    expect(left).toBe(proj.boardRect.x);
    expect(right).toBe(proj.boardRect.x + proj.boardRect.width);
  });

  it('los carriles de abajo tienen más profundidad (tapan a los de arriba)', () => {
    expect(proj.depthOf(3)).toBeGreaterThan(proj.depthOf(2));
  });

  it('carriles con escala vertical ≈ 0.62 (redondeada a píxel entero)', () => {
    const r = proj.cellRect({ row: 0, col: 0 });
    expect(Number.isInteger(r.height)).toBe(true);
    expect(Math.abs(r.height / r.width - 0.62)).toBeLessThan(0.01);
  });

  it('la frontera exacta entre casillas es estable aunque la altura de carril sea fraccionaria', () => {
    const frac = new LateralProjection({ rows: 5, cols: 9, cellWidth: 120, laneHeight: 74.4, originX: 100, originY: 230 });
    for (let row = 0; row < 5; row++) {
      const r = frac.cellRect({ row, col: 0 });
      expect(frac.screenToCell(r.x, r.y)).toEqual({ row, col: 0 });
    }
  });

  it('el tablero cabe en 1280×720 y queda centrado en horizontal', () => {
    const b = proj.boardRect;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(BASE_WIDTH);
    expect(b.y + b.height).toBeLessThanOrEqual(BASE_HEIGHT);
    expect(b.x).toBeCloseTo(BASE_WIDTH - (b.x + b.width), 9);
  });

  it('rechaza configuraciones inválidas', () => {
    expect(() => new LateralProjection({ rows: 0, cols: 9, cellWidth: 100, laneHeight: 60, originX: 0, originY: 0 })).toThrow();
    expect(() => new LateralProjection({ rows: 5, cols: 9, cellWidth: 0, laneHeight: 60, originX: 0, originY: 0 })).toThrow();
  });
});

/**
 * Phaser (Scale.FIT) convierte la posición del puntero en el lienzo al espacio base 1280×720.
 * Aquí se comprueba que, si esa conversión es una escala uniforme, la casilla resultante es la misma en cualquier resolución.
 */
describe('independencia de la resolución del lienzo', () => {
  const toGame = (canvasPx: number, canvasSize: number, baseSize: number) => (canvasPx * baseSize) / canvasSize;

  it.each([
    [1280, 720],
    [1920, 1080],
    [1024, 576],
    [2560, 1440],
  ])('lienzo %i×%i: el centro de cada casilla se resuelve a esa casilla', (w, h) => {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        const centre = proj.cellToScreen({ row, col });
        const canvasX = (centre.x * w) / BASE_WIDTH;
        const canvasY = (centre.y * h) / BASE_HEIGHT;
        const gx = toGame(canvasX, w, BASE_WIDTH);
        const gy = toGame(canvasY, h, BASE_HEIGHT);
        expect(proj.screenToCell(gx, gy)).toEqual({ row, col });
      }
    }
  });
});
