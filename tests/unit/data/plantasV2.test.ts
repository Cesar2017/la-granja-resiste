import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectFrames, LAYOUTS, PlantsV2ManifestSchema } from '../../../tools/sprites/plantSheetV2';
import type { RgbaImage } from '../../../tools/sprites/spriteCore';

/** Hoja sintética: un cuadrado opaco por celda; `extra` añade píxeles opacos sueltos. */
function sheet(cols: number, rows: number, cell: number, skip: number[] = [], bleed = false): RgbaImage {
  const w = cols * cell;
  const h = rows * cell;
  const data = new Uint8Array(w * h * 4);
  for (let k = 0; k < cols * rows; k++) {
    if (skip.includes(k)) continue;
    const c = k % cols;
    const r = Math.floor(k / cols);
    const pad = bleed && k === 0 ? 0 : 30;
    for (let y = r * cell + pad; y < (r + 1) * cell - pad; y++) for (let x = c * cell + pad; x < (c + 1) * cell - pad; x++) data.set([200, 100, 50, 255], (y * w + x) * 4);
  }
  return { w, h, data };
}

describe('detección de dibujos (hojas de plantas v2)', () => {
  it('encuentra un dibujo por celda y los recorta ajustados', () => {
    const f = detectFrames(sheet(3, 2, 100), 3, 2);
    expect(f).toHaveLength(6);
    expect(f.every((d) => d.image.w === 40 && d.image.h === 40 && !d.crossesCell)).toBe(true);
    expect(f[4]).toMatchObject({ cellRow: 1, cellCol: 1 });
  });

  it('una celda vacía es un error con su posición', () => {
    expect(() => detectFrames(sheet(3, 2, 100, [4]), 3, 2)).toThrow(/fila 2, columna 2/);
  });
});

describe('distribuciones y manifiesto', () => {
  it('cada distribución cabe en su cuadrícula y no repite fotogramas', () => {
    for (const [name, l] of Object.entries(LAYOUTS)) {
      const used = new Set<number>();
      for (const s of l.strips) for (let i = 0; i < (s.count ?? l.cols); i++) {
        expect(s.at + i, `${name}:${s.name}`).toBeLessThan(l.cols * l.rows);
        expect(used.has(s.at + i), `${name}:${s.name}`).toBe(false);
        used.add(s.at + i);
      }
      expect(used.size, name).toBe(l.cols * l.rows);
    }
  });

  it('el manifiesto es válido y todas sus distribuciones existen', () => {
    const m = PlantsV2ManifestSchema.parse(JSON.parse(readFileSync('assets-src/manifests/plantas-v2.json', 'utf8')));
    expect(m.atlases.length).toBe(19);
    for (const a of m.atlases) for (const s of a.sheets) expect(LAYOUTS[s.layout], `${a.id}:${s.layout}`).toBeDefined();
  });
});

describe('atlas generados', () => {
  const read = (id: string): { frames: Record<string, { pivot: { x: number; y: number } }> } => JSON.parse(readFileSync(`public/assets/atlases/${id}.json`, 'utf8')) as { frames: Record<string, { pivot: { x: number; y: number } }> };

  it('un tirador trae 42 fotogramas y se ancla por los pies; los proyectiles por el centro', () => {
    const g = read('pl_guisante');
    expect(Object.keys(g.frames)).toHaveLength(42);
    expect(g.frames['reposo/00']?.pivot.y).toBeGreaterThan(0.7);
    expect(read('pl_proyectiles').frames['guisante/vuelo/00']?.pivot).toEqual({ x: 0.5, y: 0.5 });
  });

  it('las productoras tienen 12 de balanceo y 6 de producir; los muros 6 de desgaste', () => {
    const t = read('pl_trigo');
    expect(Object.keys(t.frames).filter((k) => k.startsWith('reposo/'))).toHaveLength(12);
    expect(Object.keys(t.frames).filter((k) => k.startsWith('producir/'))).toHaveLength(6);
    expect(Object.keys(read('pl_calabaza').frames).filter((k) => k.startsWith('desgaste/'))).toHaveLength(6);
  });
});
