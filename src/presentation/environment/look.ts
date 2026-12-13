/**
 * Funciones puras del entorno (día/noche, faroles, lluvia): sin Phaser y sin azar de la simulación, para probarlas en Node.
 * El aspecto es determinista: cada gota y cada farol dependen solo de su índice y del tiempo.
 */

/** `#rrggbb` → entero 0xRRGGBB. */
export function hexToInt(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}

/** Hash entero rápido → [0, 1). Sin `Math.random`. */
export function hash01(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Brillo del farol `i` en el instante `t` (s): parpadeo suave alrededor de 1. */
export function flicker(i: number, t: number): number {
  const phase = hash01(i + 11) * Math.PI * 2;
  return 1 + 0.08 * Math.sin(t * 5.3 + phase) + 0.04 * Math.sin(t * 13.7 + phase * 1.7);
}

export interface Drop {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

const DROP_SLANT = 0.28;

/** Gota `i` de la lluvia en el instante `t` (s) dentro de un lienzo `w × h`: cae en diagonal y reaparece arriba. */
export function rainDrop(i: number, t: number, w: number, h: number): Drop {
  const speed = 620 + hash01(i * 3 + 1) * 380;
  const len = 14 + hash01(i * 3 + 2) * 16;
  const span = h + 80;
  const fall = (hash01(i * 3) * span + t * speed) % span;
  const y = fall - 40;
  const x0 = hash01(i * 7 + 5) * (w + 300) - 150;
  return { x: x0 + (fall - span / 2) * DROP_SLANT, y, dx: len * DROP_SLANT, dy: len };
}

/** Acerca `current` a `target` a razón `rate` por segundo (enciende y apaga la lluvia sin saltos). */
export function approach(current: number, target: number, rate: number, dt: number): number {
  const step = rate * dt;
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}
