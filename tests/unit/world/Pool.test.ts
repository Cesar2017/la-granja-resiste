import { describe, expect, it } from 'vitest';
import { Pool } from '../../../src/engine/world/Pool';

interface Bullet { x: number }

describe('Pool', () => {
  it('reutiliza objetos liberados y llama a reset', () => {
    const p = new Pool<Bullet>(() => ({ x: 0 }), (b) => { b.x = 0; });
    const a = p.acquire();
    a.x = 7;
    p.release(a);
    const b = p.acquire();
    expect(b).toBe(a);
    expect(b.x).toBe(0);
    expect(p.created).toBe(1);
  });

  it('prewarm crea objetos por adelantado', () => {
    const p = new Pool<Bullet>(() => ({ x: 0 }), undefined, 10);
    expect(p.created).toBe(10);
    expect(p.available).toBe(10);
    expect(p.active).toBe(0);
  });

  it('sin fugas: 10 000 ciclos con ≤ 100 simultáneos no hacen crecer el pool', () => {
    const p = new Pool<Bullet>(() => ({ x: 0 }));
    const live: Bullet[] = [];
    for (let i = 0; i < 10000; i++) {
      live.push(p.acquire());
      if (live.length >= 100) for (const b of live.splice(0)) p.release(b);
    }
    for (const b of live.splice(0)) p.release(b);
    expect(p.created).toBe(100);
    expect(p.active).toBe(0);
    expect(p.available).toBe(100);
  });

  it('liberar dos veces o un objeto ajeno lanza', () => {
    const p = new Pool<Bullet>(() => ({ x: 0 }));
    const a = p.acquire();
    p.release(a);
    expect(() => p.release(a)).toThrow();
    expect(() => p.release({ x: 1 })).toThrow();
  });
});
