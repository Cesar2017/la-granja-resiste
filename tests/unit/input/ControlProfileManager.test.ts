import { describe, expect, it } from 'vitest';
import { ActionMapper, ControlProfileManager, createInputSystem, InputContextStack } from '../../../src/engine/input';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { controlLabel, isReservedKey } from '../../../src/presentation/controlLabels';

const content = loadContent(rawContent);
const actions = content.get(CONTENT.inputActions);
const contexts = content.get(CONTENT.inputContexts);
const mapping = content.get(CONTENT.inputMapping);
const make = () => new ControlProfileManager(mapping, contexts);

describe('ControlProfileManager', () => {
  it('sin cambios es el perfil por defecto y el delta está vacío', () => {
    const p = make();
    expect(p.isDefault).toBe(true);
    expect(p.delta).toEqual({});
    expect(p.effective).toEqual(mapping);
  });

  it('reasigna una acción y guarda solo el delta', () => {
    const p = make();
    expect(p.rebind('PAUSE', 0, 'Key:KeyK')).toEqual({ ok: true });
    expect(p.effective.PAUSE).toEqual(['Key:KeyK']);
    expect(p.delta).toEqual({ PAUSE: ['Key:KeyK'] });
    expect(p.effective.CAMERA_SWITCH).toEqual(mapping.CAMERA_SWITCH);
  });

  it('volver al valor original quita la entrada del delta', () => {
    const p = make();
    p.rebind('PAUSE', 0, 'Key:KeyK');
    p.rebind('PAUSE', 0, 'Key:KeyP');
    expect(p.isDefault).toBe(true);
  });

  it('rechaza un control que ya usa otra acción del mismo contexto y no cambia nada', () => {
    const p = make();
    const r = p.rebind('PAUSE', 0, 'Key:Tab'); // Tab = CAMERA_SWITCH
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.reason).toBe('conflict');
    expect(p.conflictWith('PAUSE', 'Key:Tab')).toBe('CAMERA_SWITCH');
    expect(p.effective.PAUSE).toEqual(mapping.PAUSE);
  });

  it('rechaza acciones y ranuras que no existen, y la tecla repetida dentro de la misma acción', () => {
    const p = make();
    expect(p.rebind('NO_EXISTE', 0, 'Key:KeyK')).toMatchObject({ ok: false, reason: 'unknown_action' });
    expect(p.rebind('PAUSE', 5, 'Key:KeyK')).toMatchObject({ ok: false, reason: 'bad_slot' });
    expect(p.rebind('PAUSE', 0, 'tecla')).toMatchObject({ ok: false, reason: 'bad_control' });
    expect(p.rebind('SELECT_OBJECT', 1, 'Key:Digit1')).toMatchObject({ ok: false, reason: 'duplicate' });
  });

  it('el delta sobrevive a guardar y cargar, e ignora lo viejo o conflictivo', () => {
    const a = make();
    a.rebind('PAUSE', 0, 'Key:KeyK');
    a.rebind('SELECT_OBJECT', 0, 'Key:KeyZ');
    const b = make();
    b.load({ ...a.delta, ACCION_VIEJA: ['Key:KeyA'], CAMERA_SWITCH: ['Key:KeyK'] });
    expect(b.effective.PAUSE).toEqual(['Key:KeyK']);
    expect(b.effective.SELECT_OBJECT?.[0]).toBe('Key:KeyZ');
    expect(b.effective.CAMERA_SWITCH).toEqual(mapping.CAMERA_SWITCH); // K ya es de Pausa: se descarta
    expect(b.delta.ACCION_VIEJA).toBeUndefined();
  });

  it('resetAll restablece todo', () => {
    const p = make();
    p.rebind('PAUSE', 0, 'Key:KeyK');
    p.resetAll();
    expect(p.isDefault).toBe(true);
  });

  it('los controles por defecto no tienen conflictos', () => {
    const sys = createInputSystem(actions, contexts, mapping);
    expect(sys.resolver.validateProfile(sys.profile.effective, contexts)).toEqual([]);
  });
});

describe('reasignación en vivo', () => {
  it('ActionMapper.setMapping cambia qué tecla dispara la acción', () => {
    const stack = new InputContextStack(contexts);
    stack.reset(['MainMenu']);
    const mapper = new ActionMapper(actions, { CONFIRM: ['Key:Enter'] }, stack);
    const press = (control: string) => mapper.map([{ device: 'keyboard', deviceId: 'k', control, value: 1, time: 0 }]);
    const release = (control: string) => mapper.map([{ device: 'keyboard', deviceId: 'k', control, value: 0, time: 1 }]);
    expect(press('Key:Enter').map((e) => e.action)).toEqual(['CONFIRM']);
    release('Key:Enter');
    mapper.setMapping({ CONFIRM: ['Key:Space'] }, 2);
    expect(press('Key:Enter')).toEqual([]);
    expect(press('Key:Space').map((e) => e.action)).toEqual(['CONFIRM']);
  });

  it('applyProfile pone al día las teclas capturadas por los adaptadores', () => {
    const sys = createInputSystem(actions, contexts, mapping);
    expect(sys.boundControls.has('Key:KeyP')).toBe(true);
    sys.profile.rebind('PAUSE', 0, 'Key:KeyK');
    sys.applyProfile(0);
    expect(sys.boundControls.has('Key:KeyK')).toBe(true);
    expect(sys.boundControls.has('Key:KeyP')).toBe(false);
  });
});

describe('etiquetas de teclas', () => {
  it('muestra nombres cortos', () => {
    expect(controlLabel('Key:KeyP')).toBe('P');
    expect(controlLabel('Key:Digit3')).toBe('3');
    expect(controlLabel('Key:ArrowUp')).toBe('↑');
    expect(controlLabel('Key:Escape')).toBe('Esc');
    expect(controlLabel('Shift+Mouse:Left')).toBe('Mouse Left');
  });

  it('reserva modificadores y Escape', () => {
    expect(isReservedKey('ShiftLeft')).toBe(true);
    expect(isReservedKey('Escape')).toBe(true);
    expect(isReservedKey('KeyK')).toBe(false);
  });
});
