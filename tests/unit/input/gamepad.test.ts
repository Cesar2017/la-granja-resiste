import { describe, expect, it } from 'vitest';
import { GamepadTracker, createInputSystem, mergeMappings, type PadSnapshot } from '../../../src/engine/input';
import { CONTENT, loadContent, validateContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { CONTEXTS, registerGameplayHandlers, registerPlacementHandlers } from '../../../src/game/input/farm-actions';
import { PlacementController } from '../../../src/game/input/PlacementController';
import type { GameCommand } from '../../../src/game/session/commands';
import { slotOfAbilityControl } from '../../../src/game/input/AbilityController';
import { GamepadAdapter, type PadSource, type PadStatus } from '../../../src/presentation/input/GamepadAdapter';
import { stepFocus } from '../../../src/presentation/ui/MenuNavigator';

const content = loadContent(rawContent);
const actions = content.get(CONTENT.inputActions);
const contexts = content.get(CONTENT.inputContexts);
const merged = mergeMappings(content.get(CONTENT.inputMapping), content.get(CONTENT.inputPadMapping));

const pad = (pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): PadSnapshot => ({
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
  axes,
});

describe('GamepadTracker', () => {
  it('convierte botones en pulsar y soltar con sus nombres estándar', () => {
    const t = new GamepadTracker();
    expect(t.update(pad([0]), 0)).toEqual([{ control: 'Pad:A', value: 1 }]);
    expect(t.update(pad([0]), 0.1)).toEqual([]);
    expect(t.update(pad([]), 0.2)).toEqual([{ control: 'Pad:A', value: 0 }]);
    expect(t.update(pad([9, 4]), 0.3).map((c) => c.control).sort()).toEqual(['Pad:LB', 'Pad:Start']);
  });

  it('el stick pasa a una dirección con zona muerta y manda el eje más inclinado', () => {
    const t = new GamepadTracker();
    expect(t.update(pad([], [0.3, 0.2, 0, 0]), 0)).toEqual([]); // dentro de la zona muerta
    expect(t.update(pad([], [0.9, 0.2, 0, 0]), 0.1)).toEqual([{ control: 'Pad:LeftStickRight', value: 1 }]);
    expect(t.update(pad([], [0.6, -0.9, 0, 0]), 0.2).map((c) => `${c.control}:${c.value}`)).toEqual(['Pad:LeftStickUp:1', 'Pad:LeftStickRight:0']);
  });

  it('las direcciones se repiten al mantenerlas; los botones normales no', () => {
    const t = new GamepadTracker({ repeatDelay: 0.4, repeatEvery: 0.1 });
    t.update(pad([13]), 0); // cruceta abajo
    expect(t.update(pad([13]), 0.3)).toEqual([]);
    expect(t.update(pad([13]), 0.45)).toEqual([{ control: 'Pad:DpadDown', value: 0 }, { control: 'Pad:DpadDown', value: 1 }]);
    expect(t.update(pad([13]), 0.5)).toEqual([]);
    expect(t.update(pad([13]), 0.6)).toHaveLength(2);
    const a = new GamepadTracker();
    a.update(pad([0]), 0);
    expect(a.update(pad([0]), 5)).toEqual([]);
  });

  it('releaseAll suelta lo que estuviera pulsado (mando desconectado)', () => {
    const t = new GamepadTracker();
    t.update(pad([0, 1]), 0);
    expect(t.releaseAll().map((c) => c.control).sort()).toEqual(['Pad:A', 'Pad:B']);
    expect(t.releaseAll()).toEqual([]);
  });
});

describe('mapeo del mando', () => {
  it('se mezcla sin tocar los índices del teclado y no tiene conflictos', () => {
    const keyboard = content.get(CONTENT.inputMapping);
    expect(merged.CONFIRM).toEqual([...(keyboard.CONFIRM ?? []), 'Pad:A']);
    expect(merged.SELECT_OBJECT?.slice(0, 9)).toEqual(keyboard.SELECT_OBJECT);
    const sys = createInputSystem(actions, contexts, merged);
    expect(sys.resolver.validateProfile(merged, contexts)).toEqual([]);
    expect(mergeMappings({ A: ['Key:KeyA'] }, { A: ['Key:KeyA', 'Pad:A'] })).toEqual({ A: ['Key:KeyA', 'Pad:A'] });
  });

  it('un control que no es de mando o una acción desconocida invalidan los datos', () => {
    expect(validateContent({ ...rawContent, inputPadMapping: { CONFIRM: ['Key:Enter'] } }).ok).toBe(false);
    expect(validateContent({ ...rawContent, inputPadMapping: { NO_EXISTE: ['Pad:A'] } }).ok).toBe(false);
  });
});

describe('jugar con mando', () => {
  function setup() {
    const sys = createInputSystem(actions, contexts, merged);
    sys.stack.reset([CONTEXTS.gameplay]);
    const sent: GameCommand[] = [];
    const slots = ['molino_viento', 'fardo_paja', 'gallina', 'linea_tiza'];
    const c = new PlacementController({ stack: sys.stack, slots, rows: 5, cols: 9, canPlace: () => ({ ok: true }), hasDefenseAt: () => false, send: (m) => sent.push(m) });
    registerGameplayHandlers(sys.dispatcher, { cellAt: () => null, selectCell: () => undefined, pause: () => undefined });
    registerPlacementHandlers(sys.dispatcher, c, { cellAt: () => null, selectCell: () => undefined });
    let sink: ((r: import('../../../src/engine/input').RawInput) => void) | null = null;
    sys.manager.attach({ kind: 'virtual', connect: (s) => { sink = s; }, disconnect: () => { sink = null; } });
    let now = 1000;
    const tap = (control: string): void => {
      sink?.({ device: 'gamepad', deviceId: 'pad0', control, value: 1, time: now });
      sys.manager.pump((now += 16));
      sink?.({ device: 'gamepad', deviceId: 'pad0', control, value: 0, time: now });
      sys.manager.pump((now += 16));
    };
    return { c, sent, tap };
  }

  it('RB y LB recorren la barra de objetos dando la vuelta', () => {
    const { c, tap } = setup();
    tap('Pad:RB');
    expect(c.current.placing).toBe('molino_viento');
    tap('Pad:RB');
    expect(c.current.placing).toBe('fardo_paja');
    tap('Pad:LB');
    tap('Pad:LB');
    expect(c.current.placing).toBe('linea_tiza'); // anterior al primero: el último
  });

  it('cruceta mueve el cursor y A coloca el objeto elegido', () => {
    const { c, sent, tap } = setup();
    tap('Pad:RB');
    tap('Pad:DpadDown'); // el cursor aparece en el centro
    expect(c.current.cursor).toEqual({ row: 2, col: 4 });
    tap('Pad:DpadLeft');
    expect(c.current.cursor).toEqual({ row: 2, col: 3 });
    tap('Pad:A');
    expect(sent).toEqual([{ type: 'place', defId: 'molino_viento', cell: { row: 2, col: 3 } }]);
  });

  it('B suelta el objeto elegido', () => {
    const { c, tap } = setup();
    tap('Pad:RB');
    tap('Pad:B');
    expect(c.current.placing).toBeNull();
  });
});

describe('navegación de menús', () => {
  it('en una lista se queda en los bordes', () => {
    expect(stepFocus(0, 3, 'down')).toBe(1);
    expect(stepFocus(2, 3, 'down')).toBe(2);
    expect(stepFocus(0, 3, 'up')).toBe(0);
    expect(stepFocus(1, 3, 'left')).toBe(0);
  });

  it('en una cuadrícula salta filas y la última fila lleva al último elemento', () => {
    expect(stepFocus(2, 22, 'down', 5)).toBe(7);
    expect(stepFocus(7, 22, 'up', 5)).toBe(2);
    expect(stepFocus(18, 22, 'down', 5)).toBe(21);
    expect(stepFocus(21, 22, 'down', 5)).toBe(21);
    expect(stepFocus(1, 22, 'up', 5)).toBe(1);
  });
});

describe('stick derecho, poderes 5–6 y zoom', () => {
  it('el stick derecho da cuatro direcciones; solo arriba y abajo se repiten', () => {
    const t = new GamepadTracker({ repeatDelay: 0.4, repeatEvery: 0.1 });
    expect(t.update(pad([], [0, 0, 0, -0.9]), 0)).toEqual([{ control: 'Pad:RightStickUp', value: 1 }]);
    expect(t.update(pad([], [0, 0, 0, -0.9]), 0.5)).toHaveLength(2);
    const u = new GamepadTracker({ repeatDelay: 0.4, repeatEvery: 0.1 });
    expect(u.update(pad([], [0.9, 0, 0, 0]), 0)).toEqual([{ control: 'Pad:LeftStickRight', value: 1 }]); // el izquierdo es otro control
    u.update(pad([], [0, 0, 0, 0]), 0.05);
    expect(u.update(pad([], [0, 0, 0.9, 0]), 0.1)).toEqual([{ control: 'Pad:RightStickRight', value: 1 }]);
    expect(u.update(pad([], [0, 0, 0.9, 0]), 1)).toEqual([]); // un poder no se repite
  });

  it('el stick derecho izquierda/derecha eligen los poderes 5 y 6; X, Y, LT y RT los 1–4', () => {
    expect(['Pad:X', 'Pad:Y', 'Pad:LT', 'Pad:RT', 'Pad:RightStickLeft', 'Pad:RightStickRight'].map(slotOfAbilityControl)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(merged.SELECT_ABILITY?.slice(-6)).toEqual(['Pad:X', 'Pad:Y', 'Pad:LT', 'Pad:RT', 'Pad:RightStickLeft', 'Pad:RightStickRight']);
  });

  it('+/− del teclado y el stick derecho llegan como zoom en la partida', () => {
    const sys = createInputSystem(actions, contexts, merged);
    sys.stack.reset([CONTEXTS.gameplay]);
    const zoom: number[] = [];
    registerGameplayHandlers(sys.dispatcher, { cellAt: () => null, selectCell: () => undefined, pause: () => undefined, zoom: (d) => zoom.push(d) });
    const hold: { sink: ((r: import('../../../src/engine/input').RawInput) => void) | null } = { sink: null };
    sys.manager.attach({ kind: 'virtual', connect: (s) => { hold.sink = s; }, disconnect: () => { hold.sink = null; } });
    let now = 1000;
    for (const [device, control] of [['keyboard', 'Key:Equal'], ['keyboard', 'Key:Minus'], ['gamepad', 'Pad:RightStickUp'], ['gamepad', 'Pad:RightStickDown']] as const) {
      hold.sink?.({ device, deviceId: 'd', control, value: 1, time: now });
      sys.manager.pump((now += 16));
      hold.sink?.({ device, deviceId: 'd', control, value: 0, time: now });
      sys.manager.pump((now += 16));
    }
    expect(zoom).toEqual([1, -1, 1, -1]);
  });
});

describe('GamepadAdapter: avisos', () => {
  const source = (pads: Array<{ mapping: string; connected: boolean } | null>): PadSource => ({
    getGamepads: () => pads.map((p, i) => (p ? { index: i, connected: p.connected, mapping: p.mapping, buttons: [], axes: [] } : null)),
  });

  it('avisa al conectar un mando estándar y al desconectarlo', () => {
    const pads: Array<{ mapping: string; connected: boolean } | null> = [{ mapping: 'standard', connected: true }];
    const seen: PadStatus[] = [];
    const a = new GamepadAdapter(source(pads), (s) => seen.push(s));
    a.connect(() => undefined);
    a.poll(0);
    a.poll(16);
    expect(seen).toEqual(['connected']);
    pads[0] = null;
    a.poll(32);
    expect(seen).toEqual(['connected', 'disconnected']);
  });

  it('avisa una sola vez de un mando que no usa el mapeo estándar y no lo lee', () => {
    const seen: PadStatus[] = [];
    const sent: string[] = [];
    const a = new GamepadAdapter(source([{ mapping: '', connected: true }]), (s) => seen.push(s));
    a.connect((r) => sent.push(r.control));
    a.poll(0);
    a.poll(16);
    a.poll(32);
    expect(seen).toEqual(['unsupported']);
    expect(sent).toEqual([]);
  });
});
