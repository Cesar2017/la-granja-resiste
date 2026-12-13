import { describe, expect, it } from 'vitest';
import { COLORBLIND_MODES, MIN_TOUCH_SIZE, TEXT_SCALES, colorMatrixFor, generateTouchLayout, nextOf, scaleFontSize, textScaleFactor } from '../../../src/engine/input';

const VIEW = { width: 1280, height: 720 };
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('generateTouchLayout', () => {
  const ids = ['zoom_in', 'zoom_out', 'cancel'];

  it('diestros: columna en el borde derecho, centrada en vertical', () => {
    const l = generateTouchLayout(VIEW, ids, { leftHanded: false });
    expect(l.map((b) => b.id)).toEqual(ids);
    for (const b of l) expect(b.x + b.w).toBeLessThanOrEqual(VIEW.width);
    expect(l[0]?.x).toBeGreaterThan(VIEW.width / 2);
    const top = l[0]?.y ?? 0;
    const last = l[l.length - 1];
    expect(top + (last ? last.y + last.h - top : 0) / 2).toBeCloseTo(VIEW.height / 2, 0);
  });

  it('zurdos: el mismo diseño en el borde izquierdo', () => {
    const r = generateTouchLayout(VIEW, ids, { leftHanded: false });
    const l = generateTouchLayout(VIEW, ids, { leftHanded: true });
    expect(l[0]?.x).toBeLessThan(VIEW.width / 2);
    expect(l.map((b) => b.y)).toEqual(r.map((b) => b.y));
  });

  it('ningún botón baja de 48 px, ni se sale ni se solapa', () => {
    for (const size of [10, 48, 64, 90]) {
      const l = generateTouchLayout(VIEW, ids, { leftHanded: false, size });
      for (const b of l) {
        expect(b.w).toBeGreaterThanOrEqual(MIN_TOUCH_SIZE);
        expect(b.h).toBeGreaterThanOrEqual(MIN_TOUCH_SIZE);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y + b.h).toBeLessThanOrEqual(VIEW.height);
      }
      l.forEach((a, i) => l.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
    }
  });

  it('si no caben todos, encoge hasta 48 y luego recorta la lista', () => {
    const many = Array.from({ length: 30 }, (_, i) => `b${i}`);
    const l = generateTouchLayout(VIEW, many, { leftHanded: false, size: 80 });
    expect(l.length).toBeGreaterThan(0);
    expect(l.length).toBeLessThan(30);
    expect(l.every((b) => b.w === MIN_TOUCH_SIZE)).toBe(true);
    expect(generateTouchLayout({ width: 300, height: 40 }, ids, { leftHanded: false })).toEqual([]);
  });
});

describe('AccessibilityManager', () => {
  it('el tamaño normal no cambia nada y los demás agrandan', () => {
    expect(textScaleFactor('normal')).toBe(1);
    expect(textScaleFactor('grande')).toBeGreaterThan(1);
    expect(textScaleFactor('muy_grande')).toBeGreaterThan(textScaleFactor('grande'));
    expect(TEXT_SCALES).toHaveLength(3);
  });

  it('scaleFontSize conserva el formato y respeta lo que no entiende', () => {
    expect(scaleFontSize('20px', 1.2)).toBe('24px');
    expect(scaleFontSize(20, 1.5)).toBe(30);
    expect(scaleFontSize('2em', 1.4)).toBe('2em');
    expect(scaleFontSize(undefined, 1.4)).toBeUndefined();
    expect(scaleFontSize('20px', 1)).toBe('20px');
  });

  it('cada modo de daltonismo tiene una matriz 4×5 que conserva el blanco y el alfa; «ninguno» no filtra', () => {
    expect(colorMatrixFor('ninguno')).toBeNull();
    for (const mode of COLORBLIND_MODES.filter((m) => m !== 'ninguno')) {
      const m = colorMatrixFor(mode);
      expect(m).toHaveLength(20);
      if (!m) continue;
      for (let row = 0; row < 3; row++) {
        const sum = (m[row * 5] ?? 0) + (m[row * 5 + 1] ?? 0) + (m[row * 5 + 2] ?? 0);
        expect(sum).toBeCloseTo(1, 2);
      }
      expect(m.slice(15)).toEqual([0, 0, 0, 1, 0]);
    }
  });

  it('nextOf da la vuelta a la lista', () => {
    expect(nextOf(TEXT_SCALES, 'normal')).toBe('grande');
    expect(nextOf(TEXT_SCALES, 'muy_grande')).toBe('normal');
  });
});
