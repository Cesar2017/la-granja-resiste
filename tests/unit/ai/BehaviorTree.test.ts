import { describe, expect, it } from 'vitest';
import { action, condition, selector, sequence } from '../../../src/engine/ai';

describe('BehaviorTree mínimo', () => {
  it('condition y action devuelven éxito/fallo; una acción sin estado cuenta como éxito', () => {
    expect(condition<number>((n) => n > 1).tick(2, 0)).toBe('success');
    expect(condition<number>((n) => n > 1).tick(0, 0)).toBe('failure');
    expect(action<number>(() => undefined).tick(0, 0)).toBe('success');
    expect(action<number>(() => 'running').tick(0, 0)).toBe('running');
  });

  it('sequence se detiene en el primer hijo que no tiene éxito', () => {
    const log: string[] = [];
    const tree = sequence<null>(
      action(() => void log.push('a')),
      condition(() => false),
      action(() => void log.push('c')),
    );
    expect(tree.tick(null, 0)).toBe('failure');
    expect(log).toEqual(['a']);
  });

  it('selector devuelve el primero que no falla y no ejecuta los demás', () => {
    const log: string[] = [];
    const tree = selector<null>(
      sequence(condition(() => false), action(() => void log.push('x'))),
      action(() => void log.push('b')),
      action(() => void log.push('c')),
    );
    expect(tree.tick(null, 0)).toBe('success');
    expect(log).toEqual(['b']);
  });

  it('un hijo en curso detiene la selección y la secuencia', () => {
    expect(selector<null>(action(() => 'running'), action(() => 'success')).tick(null, 0)).toBe('running');
    expect(sequence<null>(action(() => 'running'), action(() => 'success')).tick(null, 0)).toBe('running');
  });
});
