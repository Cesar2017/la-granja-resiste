import { describe, expect, it } from 'vitest';
import { InputConflictResolver, type ContextDef } from '../../../src/engine/input';
import { validateContent, type RawContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const raw = (patch: Partial<RawContent>): RawContent => ({ ...rawContent, ...patch });
const mappingOf = (): Record<string, string[]> => clone(rawContent.inputMapping) as Record<string, string[]>;
const contextsOf = (): Array<Record<string, unknown>> => clone(rawContent.inputContexts) as Array<Record<string, unknown>>;
const messages = (r: ReturnType<typeof validateContent>): string => r.issues.map((i) => `${i.file} ${i.path} ${i.code}`).join('\n');

describe('datos de entrada reales', () => {
  it('pasan la validación y no tienen conflictos de asignación', () => {
    expect(validateContent(rawContent).ok).toBe(true);
  });

  it('el canon de controles: clic = SELECT, Esc = CANCEL, P = PAUSE, F1 = depuración', () => {
    const m = mappingOf();
    expect(m['SELECT']).toContain('Mouse:Left');
    expect(m['SELECT']).toContain('Gesture:Tap'); // el tap es el SELECT del táctil
    expect(m['CANCEL']).toContain('Key:Escape');
    expect(m['PAUSE']).toContain('Key:KeyP');
    expect(m['DEBUG_TOGGLE']).toContain('Key:F1');
    expect(m['CAMERA_SWITCH']).toContain('Key:Tab');
  });

  it('Pause y MainMenu son modales; Gameplay no', () => {
    const byId = new Map((contextsOf() as unknown as ContextDef[]).map((c) => [c.id, c]));
    expect(byId.get('Pause')?.modal).toBe(true);
    expect(byId.get('MainMenu')?.modal).toBe(true);
    expect(byId.get('Gameplay')?.modal).toBe(false);
  });
});

describe('validación de datos de entrada', () => {
  it('detecta un mismo control asignado a dos acciones del mismo contexto', () => {
    const m = mappingOf();
    m['PAUSE'] = ['Key:Escape']; // Esc ya es CANCEL, y Gameplay acepta ambas
    const r = validateContent(raw({ inputMapping: m }));
    expect(r.issues.some((i) => i.code === 'binding_conflict' && i.path === 'Key:Escape')).toBe(true);
  });

  it('mapeo a una acción que no existe', () => {
    const m = mappingOf();
    m['VOLAR'] = ['Key:KeyV'];
    expect(messages(validateContent(raw({ inputMapping: m })))).toContain('unknown_ref');
  });

  it('un contexto que acepta una acción inexistente', () => {
    const c = contextsOf();
    c[1] = { ...c[1], accepts: ['SELECT', 'FANTASMA'] };
    const r = validateContent(raw({ inputContexts: c }));
    expect(r.issues.some((i) => i.code === 'unknown_ref' && i.path === '[1].accepts[1]')).toBe(true);
  });

  it('reinterpret hacia una acción inexistente o sobre una acción no aceptada', () => {
    const c = contextsOf();
    c[1] = { ...c[1], reinterpret: { SELECT: 'ACCION_INEXISTENTE' } };
    expect(messages(validateContent(raw({ inputContexts: c })))).toContain('unknown_ref');
    const c2 = contextsOf();
    c2[2] = { ...c2[2], reinterpret: { PAUSE: 'CONFIRM' }, accepts: ['CONFIRM'] };
    expect(validateContent(raw({ inputContexts: c2 })).issues.some((i) => i.code === 'inconsistent')).toBe(true);
  });

  it('formatos inválidos: id de acción, de contexto y control', () => {
    const actions = clone(rawContent.inputActions) as Array<Record<string, unknown>>;
    actions[0] = { ...actions[0], id: 'select' };
    expect(validateContent(raw({ inputActions: actions })).ok).toBe(false);

    const c = contextsOf();
    c[0] = { ...c[0], id: 'main_menu' };
    expect(validateContent(raw({ inputContexts: c })).ok).toBe(false);

    const m = mappingOf();
    m['SELECT'] = ['Raton:Izq'];
    expect(validateContent(raw({ inputMapping: m })).ok).toBe(false);
  });

  it('ids duplicados de acciones', () => {
    const actions = clone(rawContent.inputActions) as Array<Record<string, unknown>>;
    actions.push({ ...actions[0] });
    expect(messages(validateContent(raw({ inputActions: actions })))).toContain('custom');
  });
});

describe('InputConflictResolver.validateProfile', () => {
  const ctx = (id: string, accepts: string[]): ContextDef => ({ id, modal: false, accepts, passthrough: [], reinterpret: {} });

  it('un control repetido entre contextos distintos NO es conflicto', () => {
    const r = new InputConflictResolver();
    const out = r.validateProfile({ A: ['Key:KeyX'], B: ['Key:KeyX'] }, [ctx('C1', ['A']), ctx('C2', ['B'])]);
    expect(out).toEqual([]);
  });

  it('un control repetido dentro del mismo contexto sí lo es', () => {
    const r = new InputConflictResolver();
    const out = r.validateProfile({ A: ['Key:KeyX'], B: ['Key:KeyX'] }, [ctx('C1', ['A', 'B'])]);
    expect(out).toEqual([{ control: 'Key:KeyX', actions: ['A', 'B'], context: 'C1' }]);
  });

  it('Shift+Mouse:Left y Mouse:Left son controles distintos (no chocan)', () => {
    const r = new InputConflictResolver();
    expect(r.validateProfile({ A: ['Mouse:Left'], B: ['Shift+Mouse:Left'] }, [ctx('C1', ['A', 'B'])])).toEqual([]);
  });
});
