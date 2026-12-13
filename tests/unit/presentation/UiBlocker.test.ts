import { describe, expect, it } from 'vitest';
import { UiBlocker } from '../../../src/presentation/ui/UiBlocker';
import { createBoardProjection } from '../../../src/presentation/projection/boardLayout';

describe('UiBlocker', () => {
  it('bloquea dentro de una zona y no fuera (izq/arriba incluidos, der/abajo excluidos)', () => {
    const b = new UiBlocker();
    b.set('btn', { x: 100, y: 50, width: 40, height: 20 });
    expect(b.blocks(100, 50)).toBe(true);
    expect(b.blocks(139.9, 69.9)).toBe(true);
    expect(b.blocks(140, 60)).toBe(false);
    expect(b.blocks(120, 70)).toBe(false);
    expect(b.blocks(99, 60)).toBe(false);
  });

  it('remove y clear quitan zonas', () => {
    const b = new UiBlocker();
    b.set('a', { x: 0, y: 0, width: 10, height: 10 });
    b.set('b', { x: 20, y: 0, width: 10, height: 10 });
    b.remove('a');
    expect(b.blocks(5, 5)).toBe(false);
    expect(b.blocks(25, 5)).toBe(true);
    b.clear();
    expect(b.blocks(25, 5)).toBe(false);
  });

  it('un clic sobre un botón del HUD que se solapa con el tablero no selecciona casilla', () => {
    const proj = createBoardProjection(5, 9);
    const blocker = new UiBlocker();
    const cell = proj.cellRect({ row: 0, col: 8 });
    blocker.set('hud/panel', { x: cell.x, y: cell.y, width: cell.width, height: cell.height });
    const click = (x: number, y: number) => (blocker.blocks(x, y) ? null : proj.screenToCell(x, y));
    expect(click(cell.x + 5, cell.y + 5)).toBeNull();
    expect(click(cell.x - 5, cell.y + 5)).toEqual({ row: 0, col: 7 });
  });
});
