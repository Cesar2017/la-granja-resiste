import { describe, expect, it } from 'vitest';
import { approach, flicker, hash01, hexToInt, rainDrop } from '../../../src/presentation/environment/look';

describe('entorno: funciones puras', () => {
  it('hexToInt convierte #rrggbb', () => {
    expect(hexToInt('#ffc866')).toBe(0xffc866);
    expect(hexToInt('#000000')).toBe(0);
  });

  it('hash01 es determinista y queda en [0, 1)', () => {
    for (let i = 0; i < 500; i++) {
      const v = hash01(i);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      expect(hash01(i)).toBe(v);
    }
  });

  it('el parpadeo de los faroles es suave y distinto entre faroles', () => {
    for (let t = 0; t < 10; t += 0.1) {
      expect(flicker(0, t)).toBeGreaterThan(0.85);
      expect(flicker(0, t)).toBeLessThan(1.15);
    }
    expect(flicker(0, 1)).not.toBe(flicker(1, 1));
  });

  it('las gotas caen, reaparecen arriba y son reproducibles', () => {
    const a = rainDrop(5, 0.2, 1280, 720);
    expect(rainDrop(5, 0.2, 1280, 720)).toEqual(a);
    const b = rainDrop(5, 0.3, 1280, 720);
    expect(b.y).toBeGreaterThan(a.y);
    for (let i = 0; i < 110; i++) {
      for (const t of [0, 1.7, 33.3]) {
        const d = rainDrop(i, t, 1280, 720);
        expect(d.y).toBeGreaterThanOrEqual(-40);
        expect(d.y).toBeLessThanOrEqual(760);
      }
    }
  });

  it('approach llega al destino sin pasarse', () => {
    expect(approach(0, 1, 2, 0.25)).toBe(0.5);
    expect(approach(0.9, 1, 2, 0.25)).toBe(1);
    expect(approach(1, 0, 1, 2)).toBe(0);
  });
});
