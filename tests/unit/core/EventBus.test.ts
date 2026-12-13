import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/engine/core/EventBus';
import { Logger } from '../../../src/engine/core/Logger';

type Ev = { 'a/done': { n: number }; 'b/done': { s: string } };

describe('EventBus', () => {
  it('emit entrega de inmediato', () => {
    const bus = new EventBus<Ev>();
    const fn = vi.fn();
    bus.on('a/done', fn);
    bus.emit('a/done', { n: 1 });
    expect(fn).toHaveBeenCalledWith({ n: 1 });
  });

  it('queue no entrega hasta flush, y en orden', () => {
    const bus = new EventBus<Ev>();
    const seen: string[] = [];
    bus.on('a/done', (p) => seen.push(`a${p.n}`));
    bus.on('b/done', (p) => seen.push(`b${p.s}`));
    bus.queue('a/done', { n: 1 });
    bus.queue('b/done', { s: 'x' });
    bus.queue('a/done', { n: 2 });
    expect(seen).toEqual([]);
    expect(bus.queuedCount).toBe(3);
    bus.flush();
    expect(seen).toEqual(['a1', 'bx', 'a2']);
    expect(bus.queuedCount).toBe(0);
  });

  it('lo encolado durante un flush se entrega en el siguiente flush', () => {
    const bus = new EventBus<Ev>();
    const seen: number[] = [];
    bus.on('a/done', (p) => {
      seen.push(p.n);
      if (p.n === 1) bus.queue('a/done', { n: 2 });
    });
    bus.queue('a/done', { n: 1 });
    bus.flush();
    expect(seen).toEqual([1]);
    bus.flush();
    expect(seen).toEqual([1, 2]);
  });

  it('unsubscribe deja de entregar, incluso durante una emisión', () => {
    const bus = new EventBus<Ev>();
    const fn = vi.fn();
    const off = bus.on('a/done', fn);
    bus.emit('a/done', { n: 1 });
    off();
    bus.emit('a/done', { n: 2 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('con logger, un manejador que lanza no impide a los demás', () => {
    const sink = vi.fn();
    const bus = new EventBus<Ev>(new Logger('error', sink));
    const ok = vi.fn();
    bus.on('a/done', () => { throw new Error('boom'); });
    bus.on('a/done', ok);
    bus.emit('a/done', { n: 1 });
    expect(ok).toHaveBeenCalled();
    expect(sink).toHaveBeenCalled();
  });

  it('sin logger, el error se propaga', () => {
    const bus = new EventBus<Ev>();
    bus.on('a/done', () => { throw new Error('boom'); });
    expect(() => bus.emit('a/done', { n: 1 })).toThrow('boom');
  });
});
