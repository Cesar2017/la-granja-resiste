import { describe, expect, it } from 'vitest';
import { ContentRegistry, contentKey } from '../../../src/engine/data/ContentRegistry';
import { collectProvisionals } from '../../../src/engine/data/provisional';
import { formatPath } from '../../../src/engine/data/issues';

interface Thing { readonly id: string; readonly n: { readonly v: number } }
const THINGS = contentKey<readonly Thing[]>('things');

describe('ContentRegistry', () => {
  it('provide + get devuelve el dato', () => {
    const r = new ContentRegistry();
    r.provide(THINGS, [{ id: 'a', n: { v: 1 } }]);
    expect(r.get(THINGS)).toHaveLength(1);
    expect(r.has(THINGS)).toBe(true);
  });

  it('congela en profundidad', () => {
    const r = new ContentRegistry();
    r.provide(THINGS, [{ id: 'a', n: { v: 1 } }]);
    const first = r.get(THINGS)[0];
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first?.n)).toBe(true);
    expect(() => { (first as { id: string }).id = 'x'; }).toThrow();
  });

  it('rechaza duplicados y claves ausentes', () => {
    const r = new ContentRegistry();
    r.provide(THINGS, []);
    expect(() => r.provide(THINGS, [])).toThrow();
    expect(() => new ContentRegistry().get(THINGS)).toThrow();
  });

  it('getById encuentra o lanza', () => {
    const r = new ContentRegistry();
    r.provide(THINGS, [{ id: 'a', n: { v: 1 } }, { id: 'b', n: { v: 2 } }]);
    expect(r.getById(THINGS, 'b').n.v).toBe(2);
    expect(() => r.getById(THINGS, 'zzz')).toThrow();
  });
});

describe('collectProvisionals', () => {
  it('lista los objetos con provisional: true, con su ruta', () => {
    const data = [{ id: 'a' }, { id: 'b', provisional: true }, { id: 'c', inner: { provisional: true } }];
    expect(collectProvisionals('x.json', data).map((e) => e.path)).toEqual(['[1]', '[2].inner']);
  });

  it('ignora provisional: false', () => {
    expect(collectProvisionals('x.json', { provisional: false })).toEqual([]);
  });

  it('marca la raíz con ruta vacía', () => {
    expect(collectProvisionals('x.json', { provisional: true })).toEqual([{ file: 'x.json', path: '' }]);
  });
});

describe('formatPath', () => {
  it('formatea índices y propiedades', () => {
    expect(formatPath([3, 'params', 'projectile'])).toBe('[3].params.projectile');
    expect(formatPath(['a', 0, 'b'])).toBe('a[0].b');
    expect(formatPath([])).toBe('');
  });
});
