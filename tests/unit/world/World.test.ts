import { describe, expect, it } from 'vitest';
import { World } from '../../../src/engine/world/World';
import { entityGen, entityIndex } from '../../../src/engine/world/EntityId';

const hp = (n: number) => ({ hp: n, max: n });

describe('World', () => {
  it('crea entidades con ids distintos', () => {
    const w = new World();
    const a = w.create();
    const b = w.create();
    expect(a).not.toBe(b);
    expect(w.count).toBe(2);
    expect(w.isAlive(a)).toBe(true);
  });

  it('add / get / has / remove', () => {
    const w = new World();
    const e = w.create();
    expect(w.has(e, 'health')).toBe(false);
    w.add(e, 'health', hp(10));
    expect(w.has(e, 'health')).toBe(true);
    expect(w.get(e, 'health')).toEqual(hp(10));
    w.remove(e, 'health');
    expect(w.get(e, 'health')).toBeUndefined();
  });

  it('destroy es diferido hasta flushDestroyed', () => {
    const w = new World();
    const e = w.create();
    w.add(e, 'health', hp(5));
    w.destroy(e);
    expect(w.isAlive(e)).toBe(true);
    expect(w.isPendingDestroy(e)).toBe(true);
    expect(w.flushDestroyed()).toBe(1);
    expect(w.isAlive(e)).toBe(false);
    expect(w.get(e, 'health')).toBeUndefined();
    expect(w.count).toBe(0);
  });

  it('destruir dos veces no rompe el contador', () => {
    const w = new World();
    const e = w.create();
    w.destroy(e);
    w.destroy(e);
    expect(w.flushDestroyed()).toBe(1);
    w.destroy(e); // ya muerta
    expect(w.flushDestroyed()).toBe(0);
    expect(w.count).toBe(0);
  });

  it('recicla el índice con otra generación: el id viejo queda inválido', () => {
    const w = new World();
    const old = w.create();
    w.add(old, 'health', hp(1));
    w.destroy(old);
    w.flushDestroyed();
    const fresh = w.create();
    expect(entityIndex(fresh)).toBe(entityIndex(old));
    expect(entityGen(fresh)).toBe(entityGen(old) + 1);
    expect(fresh).not.toBe(old);
    expect(w.isAlive(old)).toBe(false);
    expect(w.isAlive(fresh)).toBe(true);
    // El id viejo no ve los datos de la entidad nueva.
    w.add(fresh, 'health', hp(99));
    expect(w.get(old, 'health')).toBeUndefined();
    expect(w.has(old, 'health')).toBe(false);
  });

  it('la entidad reciclada no hereda componentes', () => {
    const w = new World();
    const a = w.create();
    w.add(a, 'health', hp(3));
    w.destroy(a);
    w.flushDestroyed();
    const b = w.create();
    expect(w.has(b, 'health')).toBe(false);
  });

  it('add sobre una entidad muerta lanza', () => {
    const w = new World();
    const e = w.create();
    w.destroy(e);
    w.flushDestroyed();
    expect(() => w.add(e, 'health', hp(1))).toThrow();
  });

  it('query devuelve solo entidades con todos los componentes', () => {
    const w = new World();
    const a = w.create();
    const b = w.create();
    const c = w.create();
    w.add(a, 'health', hp(1));
    w.add(a, 'cell', { row: 0, col: 0 });
    w.add(b, 'health', hp(1));
    w.add(c, 'cell', { row: 1, col: 1 });
    expect(w.query('health', 'cell')).toEqual([a]);
    expect(new Set(w.query('health'))).toEqual(new Set([a, b]));
    expect(w.query('pickup')).toEqual([]);
  });

  it('query excluye entidades destruidas y es determinista', () => {
    const build = () => {
      const w = new World();
      const ids = Array.from({ length: 5 }, () => w.create());
      for (const id of ids) w.add(id, 'health', hp(1));
      const victim = ids[2];
      if (victim === undefined) throw new Error('setup');
      w.destroy(victim);
      w.flushDestroyed();
      return w.query('health').map((id) => entityIndex(id));
    };
    expect(build()).toEqual([0, 1, 3, 4]);
    expect(build()).toEqual(build());
  });

  it('clear deja el mundo vacío', () => {
    const w = new World();
    const e = w.create();
    w.add(e, 'health', hp(1));
    w.clear();
    expect(w.count).toBe(0);
    expect(w.query('health')).toEqual([]);
  });

  it('mantiene estable el número de entidades al crear y destruir en bucle', () => {
    const w = new World();
    for (let i = 0; i < 5000; i++) {
      const e = w.create();
      w.add(e, 'health', hp(1));
      w.destroy(e);
      w.flushDestroyed();
    }
    expect(w.count).toBe(0);
    const e = w.create();
    expect(entityIndex(e)).toBe(0); // siempre reutiliza el mismo índice
  });
});
