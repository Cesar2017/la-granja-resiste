import { describe, expect, it, vi } from 'vitest';
import { registerGameplayHandlers, registerMenuHandlers, registerPauseHandlers } from '../../../src/game/input/farm-actions';
import { key, mouse, realInput } from './helpers';

describe('manejadores de la granja (con el sistema de entrada real)', () => {
  it('clic en el tablero → selectCell con la casilla que da el servicio inyectado', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const target = { cellAt: vi.fn(() => ({ row: 2, col: 4 })), selectCell: vi.fn(), pause: vi.fn() };
    registerGameplayHandlers(s.dispatcher, target);
    s.send(mouse('Left', 1, 640, 400));
    s.pump();
    expect(target.cellAt).toHaveBeenCalledWith(640, 400);
    expect(target.selectCell).toHaveBeenCalledWith({ row: 2, col: 4 });
  });

  it('clic fuera del tablero → selectCell(null)', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const target = { cellAt: () => null, selectCell: vi.fn(), pause: vi.fn() };
    registerGameplayHandlers(s.dispatcher, target);
    s.send(mouse('Left', 1, 5, 5));
    s.pump();
    expect(target.selectCell).toHaveBeenCalledWith(null);
  });

  it('clic sobre la UI (uiCaptured) → no toca el tablero', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const target = { cellAt: () => ({ row: 0, col: 0 }), selectCell: vi.fn(), pause: vi.fn() };
    registerGameplayHandlers(s.dispatcher, target);
    s.send(mouse('Left', 1, 1170, 35, { uiCaptured: true }));
    s.pump();
    expect(target.selectCell).not.toHaveBeenCalled();
  });

  it('Esc y P pausan; F1 solo si hay depuración', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const target = { cellAt: () => null, selectCell: vi.fn(), pause: vi.fn(), toggleDebug: vi.fn() };
    registerGameplayHandlers(s.dispatcher, target);
    s.send(key('Escape', 1), key('KeyP', 1), key('F1', 1));
    s.pump();
    expect(target.pause).toHaveBeenCalledTimes(2);
    expect(target.toggleDebug).toHaveBeenCalledTimes(1);
  });

  it('sin toggleDebug (producción), F1 no hace nada', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const target = { cellAt: () => null, selectCell: vi.fn(), pause: vi.fn() };
    const off = registerGameplayHandlers(s.dispatcher, target);
    s.send(key('F1', 1));
    expect(() => s.pump()).not.toThrow();
    off();
  });

  it('flujo completo: Esc pausa → en Pause, clic ignorado y Esc reanuda', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const select = vi.fn();
    let resumed = 0;
    registerGameplayHandlers(s.dispatcher, {
      cellAt: () => ({ row: 0, col: 0 }),
      selectCell: select,
      pause: () => s.stack.push('Pause'),
    });
    registerPauseHandlers(s.dispatcher, { resume: () => { resumed++; s.stack.pop('Pause'); } });

    s.send(key('Escape', 1));
    s.pump();
    expect(s.stack.top?.id).toBe('Pause');

    s.send(key('Escape', 0), mouse('Left', 1, 300, 300));
    s.pump();
    expect(select).not.toHaveBeenCalled(); // modal: el tablero no recibe el clic

    s.send(mouse('Left', 0, 300, 300), key('Escape', 1));
    s.pump();
    expect(resumed).toBe(1);
    expect(s.stack.top?.id).toBe('Gameplay');
  });

  it('Pause: PAUSE y CANCEL reanudan una sola vez cada uno', () => {
    const s = realInput();
    s.stack.reset(['Pause']);
    const resume = vi.fn();
    registerPauseHandlers(s.dispatcher, { resume });
    s.send(key('KeyP', 1));
    s.pump();
    s.send(key('KeyP', 0), key('Escape', 1));
    s.pump();
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it('MainMenu: Enter empieza', () => {
    const s = realInput();
    s.stack.reset(['MainMenu']);
    const start = vi.fn();
    registerMenuHandlers(s.dispatcher, { start });
    s.send(key('Enter', 1));
    s.pump();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('la función devuelta retira los manejadores', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const target = { cellAt: () => null, selectCell: vi.fn(), pause: vi.fn() };
    const off = registerGameplayHandlers(s.dispatcher, target);
    off();
    s.send(key('KeyP', 1));
    s.pump();
    expect(target.pause).not.toHaveBeenCalled();
  });
});
