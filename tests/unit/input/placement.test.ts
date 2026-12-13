import { describe, expect, it, vi } from 'vitest';
import type { CellCoord } from '../../../src/engine/grid/Grid';
import type { PlacementResult } from '../../../src/engine/grid/PlacementRules';
import { CONTEXTS, registerGameplayHandlers, registerPlacementHandlers } from '../../../src/game/input/farm-actions';
import { PlacementController, slotOfControl } from '../../../src/game/input/PlacementController';
import type { GameCommand } from '../../../src/game/session/commands';
import { key, label, mouse, realInput } from './helpers';

const SLOTS = ['molino_viento', 'fardo_paja', 'gallina', 'linea_tiza'];
/** Casilla del clic: columna = x/100, fila = y/100 (la proyección real no hace falta aquí). */
const cellAt = (x: number, y: number): CellCoord | null => (x < 0 || x >= 900 || y < 0 || y >= 500 ? null : { row: Math.floor(y / 100), col: Math.floor(x / 100) });

function setup(opts: { blocked?: (c: CellCoord) => boolean; defenses?: CellCoord[] } = {}) {
  const s = realInput();
  s.stack.reset([CONTEXTS.gameplay]);
  const sent: GameCommand[] = [];
  const selected: Array<CellCoord | null> = [];
  const pause = vi.fn();
  const canPlace = (_id: string, c: CellCoord): PlacementResult => (opts.blocked?.(c) ? { ok: false, reason: 'occupied' } : { ok: true });
  const controller = new PlacementController({
    stack: s.stack,
    slots: SLOTS,
    rows: 5,
    cols: 9,
    canPlace,
    hasDefenseAt: (c) => (opts.defenses ?? []).some((d) => d.row === c.row && d.col === c.col),
    send: (cmd) => sent.push(cmd),
  });
  const selectCell = (c: CellCoord | null): void => {
    selected.push(c);
    controller.inspect(c);
  };
  registerGameplayHandlers(s.dispatcher, { cellAt, selectCell, pause });
  registerPlacementHandlers(s.dispatcher, controller, { cellAt, selectCell });
  return { ...s, controller, sent, selected, pause };
}

describe('slotOfControl', () => {
  it('lee la ranura de las teclas numéricas', () => {
    expect(slotOfControl('Key:Digit3')).toBe(3);
    expect(slotOfControl('Key:Numpad1')).toBe(1);
    expect(slotOfControl('Key:Digit0')).toBeNull();
    expect(slotOfControl('Key:KeyA')).toBeNull();
  });
});

describe('elegir objeto', () => {
  it('la tecla 2 elige la segunda ranura y apila ObjectPlacement', () => {
    const s = setup();
    s.send(key('Digit2', 1));
    s.pump();
    expect(s.controller.current.placing).toBe('fardo_paja');
    expect(s.stack.ids).toEqual(['Gameplay', 'ObjectPlacement']);
  });

  it('la misma tecla otra vez lo suelta; una ranura vacía no hace nada', () => {
    const s = setup();
    s.send(key('Digit1', 1), key('Digit1', 0));
    s.pump();
    s.send(key('Digit1', 1), key('Digit1', 0));
    s.pump();
    expect(s.controller.current.placing).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay']);
    s.send(key('Digit8', 1));
    s.pump();
    expect(s.controller.current.placing).toBeNull();
  });

  it('cambiar de objeto no apila dos veces el contexto', () => {
    const s = setup();
    s.send(key('Digit1', 1), key('Digit1', 0));
    s.pump(); // una misma acción no se entrega dos veces en un frame: cada pulsación, en su frame
    s.send(key('Digit3', 1), key('Digit3', 0));
    s.pump();
    expect(s.controller.current.placing).toBe('gallina');
    expect(s.stack.ids).toEqual(['Gameplay', 'ObjectPlacement']);
  });
});

describe('colocar con el puntero', () => {
  it('SELECT se reinterpreta como PLACE_OBJECT: un clic coloca y suelta el objeto', () => {
    const s = setup();
    s.controller.choose('gallina');
    s.send(mouse('Left', 1, 350, 250));
    const events = s.pump();
    expect(events.map(label)).toContain('ObjectPlacement/PLACE_OBJECT:started');
    expect(events.map(label)).not.toContain('Gameplay/SELECT:started');
    expect(s.sent).toEqual([{ type: 'place', defId: 'gallina', cell: { row: 2, col: 3 } }]);
    expect(s.controller.current.placing).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay']);
    expect(s.selected).toEqual([]); // no se selecciona la casilla mientras se coloca
  });

  it('Mayús + clic sigue colocando el mismo objeto', () => {
    const s = setup();
    s.controller.choose('fardo_paja');
    s.send(key('ShiftLeft', 1), mouse('Left', 1, 150, 150), mouse('Left', 0, 150, 150));
    s.pump();
    s.send(mouse('Left', 1, 250, 150), mouse('Left', 0, 250, 150));
    s.pump();
    expect(s.sent).toEqual([
      { type: 'place', defId: 'fardo_paja', cell: { row: 1, col: 1 } },
      { type: 'place', defId: 'fardo_paja', cell: { row: 1, col: 2 } },
    ]);
    expect(s.controller.current.placing).toBe('fardo_paja');
  });

  it('Mayús + clic sin objeto elegido selecciona la casilla como un clic normal', () => {
    const s = setup();
    s.send(key('ShiftLeft', 1), mouse('Left', 1, 150, 150));
    s.pump();
    expect(s.selected).toEqual([{ row: 1, col: 1 }]);
    expect(s.sent).toEqual([]);
  });

  it('en una casilla no válida no envía nada, sigue elegido y guarda el motivo', () => {
    const s = setup({ blocked: (c) => c.row === 0 });
    s.controller.choose('molino_viento');
    s.send(mouse('Left', 1, 50, 50));
    s.pump();
    expect(s.sent).toEqual([]);
    expect(s.controller.current.placing).toBe('molino_viento');
    expect(s.controller.current.rejection).toMatchObject({ reason: 'occupied', cell: { row: 0, col: 0 } });
  });

  it('un clic fuera del tablero no hace nada', () => {
    const s = setup();
    s.controller.choose('molino_viento');
    s.send(mouse('Left', 1, 1000, 300));
    s.pump();
    expect(s.sent).toEqual([]);
    expect(s.controller.current.placing).toBe('molino_viento');
  });

  it('un clic sobre la UI (uiCaptured) no coloca', () => {
    const s = setup();
    s.controller.choose('molino_viento');
    s.send(mouse('Left', 1, 350, 250, { uiCaptured: true }));
    s.pump();
    expect(s.sent).toEqual([]);
  });

  it('un toque (Gesture:Tap) también coloca', () => {
    const s = setup();
    s.controller.choose('linea_tiza');
    s.send({ device: 'touch', deviceId: 'p2', control: 'Gesture:Tap', value: 1, pos: { x: 450, y: 350 }, pointerId: 2, time: 0 });
    s.send({ device: 'touch', deviceId: 'p2', control: 'Gesture:Tap', value: 0, pos: { x: 450, y: 350 }, pointerId: 2, time: 0 });
    s.pump();
    expect(s.sent).toEqual([{ type: 'place', defId: 'linea_tiza', cell: { row: 3, col: 4 } }]);
  });
});

describe('cancelar', () => {
  it('Esc cancela la colocación y NO pausa', () => {
    const s = setup();
    s.controller.choose('gallina');
    s.send(key('Escape', 1));
    s.pump();
    expect(s.controller.current.placing).toBeNull();
    expect(s.pause).not.toHaveBeenCalled();
  });

  it('el clic derecho cancela la colocación; sin nada que cancelar no pausa', () => {
    const s = setup();
    s.controller.choose('gallina');
    s.send(mouse('Right', 1, 300, 300), mouse('Right', 0, 300, 300));
    s.pump();
    expect(s.controller.current.placing).toBeNull();
    s.send(mouse('Right', 1, 300, 300), mouse('Right', 0, 300, 300));
    s.pump();
    expect(s.pause).not.toHaveBeenCalled();
  });

  it('sin colocación, Esc sigue pausando', () => {
    const s = setup();
    s.send(key('Escape', 1));
    s.pump();
    expect(s.pause).toHaveBeenCalledTimes(1);
  });
});

describe('teclado: cursor de casillas y Enter', () => {
  it('las flechas mueven el cursor (aparece en el centro) y respetan los bordes', () => {
    const s = setup();
    s.send(key('ArrowLeft', 1), key('ArrowLeft', 0));
    s.pump();
    expect(s.controller.current.cursor).toEqual({ row: 2, col: 4 });
    for (let i = 0; i < 12; i++) {
      s.send(key('ArrowLeft', 1), key('ArrowLeft', 0), key('ArrowUp', 1), key('ArrowUp', 0));
      s.pump();
    }
    expect(s.controller.current.cursor).toEqual({ row: 0, col: 0 });
  });

  it('número + flechas + Enter coloca en la casilla del cursor', () => {
    const s = setup();
    s.send(key('Digit3', 1), key('Digit3', 0));
    s.pump();
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown']) { // la primera flecha solo muestra el cursor
      s.send(key(k, 1), key(k, 0));
      s.pump();
    }
    s.send(key('Enter', 1));
    const events = s.pump();
    expect(events.map(label)).toContain('ObjectPlacement/PLACE_OBJECT:started');
    expect(s.sent).toEqual([{ type: 'place', defId: 'gallina', cell: { row: 3, col: 6 } }]);
  });

  it('Enter sin objeto elegido selecciona la casilla del cursor', () => {
    const s = setup();
    s.send(key('ArrowUp', 1), key('ArrowUp', 0));
    s.pump();
    s.send(key('ArrowUp', 1), key('ArrowUp', 0));
    s.pump();
    s.send(key('Enter', 1));
    s.pump();
    expect(s.selected).toEqual([{ row: 1, col: 4 }]);
  });

  it('el cursor oculto no coloca nada', () => {
    const s = setup();
    s.controller.choose('gallina');
    s.send(key('Enter', 1));
    s.pump();
    expect(s.sent).toEqual([]);
  });
});

describe('inspección y retirada', () => {
  it('un clic sobre una defensa abre la inspección y Supr la retira', () => {
    const s = setup({ defenses: [{ row: 2, col: 3 }] });
    s.send(mouse('Left', 1, 350, 250), mouse('Left', 0, 350, 250));
    s.pump();
    expect(s.controller.current.inspected).toEqual({ row: 2, col: 3 });
    expect(s.stack.ids).toEqual(['Gameplay', 'ObjectInspection']);
    s.send(key('Delete', 1));
    s.pump();
    expect(s.sent).toEqual([{ type: 'remove', cell: { row: 2, col: 3 } }]);
    expect(s.controller.current.inspected).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay']);
  });

  it('Esc cierra la inspección (no pausa); un clic en una casilla vacía también', () => {
    const s = setup({ defenses: [{ row: 2, col: 3 }] });
    s.send(mouse('Left', 1, 350, 250), mouse('Left', 0, 350, 250));
    s.pump();
    s.send(key('Escape', 1), key('Escape', 0));
    s.pump();
    expect(s.controller.current.inspected).toBeNull();
    expect(s.pause).not.toHaveBeenCalled();
    s.send(mouse('Left', 1, 350, 250), mouse('Left', 0, 350, 250));
    s.pump();
    s.send(mouse('Left', 1, 50, 50), mouse('Left', 0, 50, 50));
    s.pump();
    expect(s.controller.current.inspected).toBeNull();
  });

  it('Supr sin inspección no retira nada', () => {
    const s = setup({ defenses: [{ row: 2, col: 3 }] });
    s.send(key('Delete', 1));
    s.pump();
    expect(s.sent).toEqual([]);
  });

  it('elegir un objeto cierra la inspección; mientras se coloca no se inspecciona', () => {
    const s = setup({ defenses: [{ row: 2, col: 3 }] });
    s.controller.inspect({ row: 2, col: 3 });
    s.controller.choose('gallina');
    expect(s.controller.current.inspected).toBeNull();
    s.controller.inspect({ row: 2, col: 3 });
    expect(s.controller.current.inspected).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay', 'ObjectPlacement']);
  });

  it('si la defensa inspeccionada desaparece, el panel se cierra', () => {
    const s = setup({ defenses: [{ row: 2, col: 3 }] });
    s.controller.inspect({ row: 2, col: 3 });
    s.controller.notifyRemoved({ row: 0, col: 0 });
    expect(s.controller.current.inspected).not.toBeNull();
    s.controller.notifyRemoved({ row: 2, col: 3 });
    expect(s.controller.current.inspected).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay']);
  });
});

describe('batería de conflictos', () => {
  it('ningún control está asignado a dos acciones del mismo contexto', () => {
    const s = setup();
    expect(s.resolver.validateProfile(s.mapping, s.contexts)).toEqual([]);
  });

  it('dos controles de la misma acción en un frame (Enter y Enter del teclado numérico) entregan una sola', () => {
    const s = setup();
    s.controller.choose('gallina');
    s.controller.moveCursor(0, 0); // aparece el cursor
    s.send(key('Enter', 1), key('NumpadEnter', 1));
    const events = s.pump();
    expect(events.filter((e) => e.action === 'PLACE_OBJECT')).toHaveLength(1);
    expect(s.sent).toHaveLength(1);
  });

  it('al apilar Pausa (modal) lo mantenido pasa a canceled y la colocación sigue al reanudar', () => {
    const s = setup();
    s.controller.choose('gallina');
    s.send(key('ArrowRight', 1));
    s.pump();
    const before = s.events.length;
    s.stack.push(CONTEXTS.pause);
    expect(s.events.slice(before).map(label)).toContain('ObjectPlacement/GRID_RIGHT:canceled');
    s.stack.pop(CONTEXTS.pause);
    expect(s.controller.current.placing).toBe('gallina');
  });
});
