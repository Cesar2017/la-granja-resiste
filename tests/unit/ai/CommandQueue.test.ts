import { describe, expect, it } from 'vitest';
import { CommandQueue } from '../../../src/engine/commands';

describe('CommandQueue', () => {
  it('entrega los comandos en orden de llegada y se vacía', () => {
    const q = new CommandQueue<string>();
    q.enqueue('a');
    q.enqueue('b');
    q.enqueue('c');
    expect(q.size).toBe(3);
    expect(q.drain()).toEqual(['a', 'b', 'c']);
    expect(q.size).toBe(0);
    expect(q.drain()).toEqual([]);
  });

  it('lo encolado mientras se aplica un lote espera al siguiente drain', () => {
    const q = new CommandQueue<number>();
    q.enqueue(1);
    const batch = q.drain();
    for (const n of batch) q.enqueue(n + 10); // un comando que genera otro
    expect(batch).toEqual([1]);
    expect(q.drain()).toEqual([11]);
  });

  it('clear descarta lo pendiente', () => {
    const q = new CommandQueue<number>();
    q.enqueue(1);
    q.clear();
    expect(q.drain()).toEqual([]);
  });
});
