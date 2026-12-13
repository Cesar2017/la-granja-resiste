import { describe, expect, it } from 'vitest';
import { keyBackground } from '../../tools/sprites/plantSheet';
import type { RgbaImage } from '../../tools/sprites/spriteCore';

const BG = [15, 20, 26] as const;

/** Imagen de `w`×`h` con el fondo liso y los píxeles que se indiquen. */
function sheet(w: number, h: number, paint: (x: number, y: number) => readonly [number, number, number] | null): RgbaImage {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = paint(x, y) ?? BG;
      data.set([c[0], c[1], c[2], 255], (y * w + x) * 4);
    }
  }
  return { w, h, data };
}
const alphaAt = (img: RgbaImage, x: number, y: number): number => img.data[(y * img.w + x) * 4 + 3] ?? -1;

describe('keyBackground', () => {
  it('quita el fondo conectado con el borde y conserva lo cerrado (los ojos)', () => {
    // Anillo verde 9×9 con un hueco del color del fondo en el centro.
    const img = sheet(15, 15, (x, y) => {
      const dx = Math.abs(x - 7);
      const dy = Math.abs(y - 7);
      return Math.max(dx, dy) <= 4 && Math.max(dx, dy) >= 2 ? [40, 160, 40] : null;
    });
    const out = keyBackground(img, '#0f141a', 10, 0, 100);
    expect(alphaAt(out, 0, 0)).toBe(0);
    expect(alphaAt(out, 7, 3)).toBe(255);
    expect(alphaAt(out, 7, 7)).toBe(255); // el interior dibujado con el color del fondo no se borra
  });

  it('el resplandor dorado pegado al fondo se vuelve translúcido y el centro sigue opaco', () => {
    const img = sheet(21, 11, (x) => {
      if (x === 10) return [255, 214, 80]; // semilla
      const d = Math.abs(x - 10);
      return d <= 6 ? [15 + (7 - d) * 12, 20 + (7 - d) * 9, 26 + (7 - d) * 1] : null; // gradiente cálido
    });
    const out = keyBackground(img, '#0f141a', 10, 30, 100);
    expect(alphaAt(out, 10, 5)).toBe(255);
    const near = alphaAt(out, 8, 5);
    const far = alphaAt(out, 5, 5);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeLessThan(120);
    expect(alphaAt(out, 0, 5)).toBe(0);
  });

  it('sin zona de resplandor los píxeles cálidos tenues no se tocan', () => {
    const img = sheet(9, 9, (x, y) => (x === 4 && y === 4 ? [60, 40, 20] : null));
    const out = keyBackground(img, '#0f141a', 10, 30, 100, () => false);
    expect(alphaAt(out, 4, 4)).toBe(255);
  });
});
