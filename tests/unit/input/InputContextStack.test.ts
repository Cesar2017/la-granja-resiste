import { describe, expect, it } from 'vitest';
import { InputContextStack, type ContextDef } from '../../../src/engine/input';

const def = (id: string, modal: boolean, accepts: string[], extra: Partial<ContextDef> = {}): ContextDef => ({
  id, modal, accepts, passthrough: [], reinterpret: {}, ...extra,
});

const DEFS = [
  def('Gameplay', false, ['SELECT', 'PAUSE', 'CAMERA_ZOOM']),
  def('Placement', false, ['SELECT', 'CANCEL'], { reinterpret: { SELECT: 'PLACE_OBJECT' } }),
  def('Pause', true, ['CONFIRM', 'PAUSE']),
  def('Dialog', true, ['CONFIRM'], { passthrough: ['PAUSE'] }),
];

describe('InputContextStack', () => {
  it('push, top, pop y isActive', () => {
    const s = new InputContextStack(DEFS);
    s.push('Gameplay');
    s.push('Pause');
    expect(s.top?.id).toBe('Pause');
    expect(s.ids).toEqual(['Gameplay', 'Pause']);
    expect(s.isActive('Gameplay')).toBe(true);
    expect(s.pop('Pause')).toBe(true);
    expect(s.top?.id).toBe('Gameplay');
    expect(s.pop('Pause')).toBe(false);
  });

  it('un contexto desconocido lanza; push repetido en la cima es idempotente', () => {
    const s = new InputContextStack(DEFS);
    expect(() => s.push('Nada')).toThrow();
    s.push('Gameplay');
    s.push('Gameplay');
    expect(s.ids).toEqual(['Gameplay']);
  });

  it('route: el contexto superior consume lo que acepta', () => {
    const s = new InputContextStack(DEFS);
    s.reset(['Gameplay']);
    expect(s.route('SELECT')).toEqual({ context: 'Gameplay', action: 'SELECT' });
    expect(s.route('NOPE')).toBeNull();
  });

  it('route: un contexto no modal deja pasar lo que no acepta', () => {
    const s = new InputContextStack(DEFS);
    s.reset(['Gameplay', 'Placement']);
    expect(s.route('CANCEL')?.context).toBe('Placement');
    expect(s.route('PAUSE')?.context).toBe('Gameplay'); // Placement no la acepta y no es modal
  });

  it('route: un contexto modal bloquea a los inferiores', () => {
    const s = new InputContextStack(DEFS);
    s.reset(['Gameplay', 'Pause']);
    expect(s.route('SELECT')).toBeNull();
    expect(s.route('CAMERA_ZOOM')).toBeNull();
    expect(s.route('PAUSE')?.context).toBe('Pause');
  });

  it('route: passthrough de un modal baja al siguiente', () => {
    const s = new InputContextStack(DEFS);
    s.reset(['Gameplay', 'Dialog']);
    expect(s.route('PAUSE')?.context).toBe('Gameplay');
    expect(s.route('SELECT')).toBeNull();
  });

  it('route: reinterpret cambia la acción entregada (SELECT → PLACE_OBJECT)', () => {
    const s = new InputContextStack(DEFS);
    s.reset(['Gameplay', 'Placement']);
    expect(s.route('SELECT')).toEqual({ context: 'Placement', action: 'PLACE_OBJECT' });
  });

  it('onChange avisa de push, pop y reset', () => {
    const s = new InputContextStack(DEFS);
    const seen: string[] = [];
    const off = s.onChange((c) => seen.push(`${c.type}:${c.def?.id ?? ''}`));
    s.push('Gameplay');
    s.push('Pause');
    s.pop('Pause');
    s.reset([]);
    off();
    s.push('Gameplay');
    expect(seen).toEqual(['push:Gameplay', 'push:Pause', 'pop:Pause', 'reset:']);
  });

  it('reset retira contextos huérfanos y rechaza ids desconocidos', () => {
    const s = new InputContextStack(DEFS);
    s.reset(['Gameplay', 'Pause']);
    s.reset(['Gameplay']);
    expect(s.ids).toEqual(['Gameplay']);
    expect(() => s.reset(['Nada'])).toThrow();
  });
});
