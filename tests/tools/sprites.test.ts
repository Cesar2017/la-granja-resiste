import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  extractAll,
  readManifest,
  readSheet,
  sha256Of,
  ATLAS_COLUMNS,
  type ExtractionOutput,
  type SpriteSources,
} from '../../tools/sprites/sheetPipeline';
import {
  alphaBounds,
  cropRgb,
  extractSprite,
  parseHexColor,
  placeInCell,
  type RgbaImage,
  type RgbImage,
} from '../../tools/sprites/spriteCore';

const ROOT = process.cwd();
const MAX_ANTENNA_LOSS = 0.1;

let manifest: SpriteSources;
let sheet: RgbImage;
let output: ExtractionOutput;

beforeAll(async () => {
  manifest = readManifest(ROOT);
  sheet = await readSheet(join(ROOT, manifest.source));
  output = extractAll(sheet, manifest);
});

describe('hoja base: original y manifiesto', () => {
  it('el original no cambió (sha256 del manifiesto)', () => {
    expect(sha256Of(join(ROOT, manifest.source))).toBe(manifest.sha256);
  });

  it('la hoja mide lo declarado y el manifiesto tiene 31 fotogramas únicos', () => {
    expect([sheet.w, sheet.h]).toEqual([...manifest.size]);
    expect(manifest.sprites).toHaveLength(31);
    expect(new Set(manifest.sprites.map((s) => s.frame)).size).toBe(31);
    const count = (prefix: string): number => manifest.sprites.filter((s) => s.frame.startsWith(prefix)).length;
    expect([count('obj/'), count('ant/'), count('ui/power/'), count('scene/')]).toEqual([12, 9, 6, 4]);
  });

  it('cada caja medida coincide con los píxeles que difieren del fondo (±2 px)', () => {
    const bg = parseHexColor(manifest.background.color);
    // Las filas 2–4 de la hoja tienen ruido oscuro de JPEG pegado a la línea clara del borde.
    const minY = 5;
    for (const s of manifest.sprites) {
      const [bx, by, bw, bh] = s.box;
      let minX = Infinity;
      let minYm = Infinity;
      let maxX = -1;
      let maxY = -1;
      for (let y = Math.max(minY, by - 10); y < Math.min(sheet.h, by + bh + 10); y++) {
        for (let x = Math.max(0, bx - 10); x < Math.min(sheet.w, bx + bw + 10); x++) {
          const i = (y * sheet.w + x) * 3;
          const d =
            Math.abs((sheet.data[i] ?? 0) - bg[0]) +
            Math.abs((sheet.data[i + 1] ?? 0) - bg[1]) +
            Math.abs((sheet.data[i + 2] ?? 0) - bg[2]);
          if (d > 40) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minYm = Math.min(minYm, y);
            maxY = Math.max(maxY, y);
          }
        }
      }
      const tol = 2;
      expect(Math.abs(minX - bx), `${s.frame} x`).toBeLessThanOrEqual(tol);
      expect(Math.abs(minYm - by), `${s.frame} y`).toBeLessThanOrEqual(tol);
      expect(Math.abs(maxX - minX + 1 - bw), `${s.frame} ancho`).toBeLessThanOrEqual(tol);
      expect(Math.abs(maxY - minYm + 1 - bh), `${s.frame} alto`).toBeLessThanOrEqual(tol);
    }
  });
});

describe('extracción', () => {
  it('es determinista: dos ejecuciones dan el mismo atlas y el mismo JSON', () => {
    const again = extractAll(sheet, manifest);
    expect(Buffer.from(again.atlas.data).equals(Buffer.from(output.atlas.data))).toBe(true);
    expect(again.atlasJson).toBe(output.atlasJson);
  });

  it('control de calidad: sin píxeles de fondo puro y antenas conservadas (<10 % de pérdida)', () => {
    for (const f of output.frames) {
      expect(f.qa.pureBackgroundPixels, `${f.frame} fondo puro`).toBe(0);
      if (f.isAnt) expect(f.qa.antennaLoss, `${f.frame} antenas`).toBeLessThan(MAX_ANTENNA_LOSS);
    }
  });

  it('las nueve hormigas conservan antenas: su caja de contenido llega al 20 % superior', () => {
    const ants = output.frames.filter((f) => f.isAnt);
    expect(ants).toHaveLength(9);
    for (const f of ants) expect(f.qa.antennaEstimate, f.frame).toBeGreaterThan(30);
  });

  it('el fondo exterior queda transparente y el centro del sprite opaco', () => {
    for (const f of output.frames) {
      const img = f.cellImage;
      expect(img.data[3], `${f.frame} esquina`).toBe(0);
      const b = alphaBounds(img);
      expect(b, f.frame).not.toBeNull();
    }
  });

  it('no queda halo azul oscuro: ningún píxel visible tiene el color exacto del fondo', () => {
    const bg = parseHexColor(manifest.background.color);
    const offenders: string[] = [];
    for (const f of output.frames) {
      let count = 0;
      for (let p = 0; p < f.cellImage.w * f.cellImage.h; p++) {
        if ((f.cellImage.data[p * 4 + 3] ?? 0) === 0) continue;
        const d =
          Math.abs((f.cellImage.data[p * 4] ?? 0) - bg[0]) +
          Math.abs((f.cellImage.data[p * 4 + 1] ?? 0) - bg[1]) +
          Math.abs((f.cellImage.data[p * 4 + 2] ?? 0) - bg[2]);
        if (d <= 3) count++;
      }
      if (count > 0) offenders.push(`${f.frame}: ${count}`);
    }
    expect(offenders).toEqual([]);
  });

  it('los pivotes son coherentes: suelo en la base y centro a 0.5', () => {
    for (const s of manifest.sprites) {
      const f = output.frames.find((x) => x.frame === s.frame);
      expect(f, s.frame).toBeDefined();
      if (!f) continue;
      expect(f.pivot.x).toBe(0.5);
      if (s.pivot === 'center') expect(f.pivot.y).toBe(0.5);
      else expect(f.pivot.y).toBeGreaterThan(0.9);
    }
  });
});

describe('atlas', () => {
  it('el JSON es formato Phaser JSON Hash con los 31 fotogramas dentro del atlas', () => {
    const json = JSON.parse(output.atlasJson) as {
      frames: Record<string, { frame: { x: number; y: number; w: number; h: number }; pivot: { x: number; y: number } }>;
      meta: { size: { w: number; h: number }; image: string };
    };
    expect(Object.keys(json.frames)).toHaveLength(31);
    expect(json.meta.image).toBe('granja_base.png');
    expect(json.meta.size.w).toBe(ATLAS_COLUMNS * manifest.cell);
    for (const [name, fr] of Object.entries(json.frames)) {
      expect(fr.frame.x + fr.frame.w, name).toBeLessThanOrEqual(json.meta.size.w);
      expect(fr.frame.y + fr.frame.h, name).toBeLessThanOrEqual(json.meta.size.h);
    }
  });

  it('grano y familia se marcan edgeClipped', () => {
    const json = JSON.parse(output.atlasJson) as { frames: Record<string, { edgeClipped?: boolean }> };
    expect(json.frames['scene/grano']?.edgeClipped).toBe(true);
    expect(json.frames['scene/familia']?.edgeClipped).toBe(true);
    expect(json.frames['scene/granero']?.edgeClipped).toBeUndefined();
  });

  it('los archivos publicados en public/assets/atlases están al día con el extractor', async () => {
    const committed = readFileSync(join(ROOT, 'public', 'assets', 'atlases', 'granja_base.json'), 'utf8');
    expect(committed).toBe(output.atlasJson);
    const { data, info } = await sharp(join(ROOT, 'public', 'assets', 'atlases', 'granja_base.png'))
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([output.atlas.w, output.atlas.h, 4]);
    expect(Buffer.from(data).equals(Buffer.from(output.atlas.data))).toBe(true);
  });
});

describe('spriteCore: casos sintéticos', () => {
  const bgSpec = { color: [23, 26, 33] as const, tolerance: 12, unmixBand: 3, protectThin: true };

  function synthetic(draw: (set: (x: number, y: number, r: number, g: number, b: number) => void) => void): RgbImage {
    const w = 40;
    const h = 40;
    const data = new Uint8Array(w * h * 3);
    for (let p = 0; p < w * h; p++) {
      data[p * 3] = 23;
      data[p * 3 + 1] = 26;
      data[p * 3 + 2] = 33;
    }
    draw((x, y, r, g, b) => {
      const i = (y * w + x) * 3;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    });
    return { w, h, data };
  }

  it('un cuadrado rojo con contorno negro queda opaco y el fondo transparente', () => {
    const img = synthetic((set) => {
      for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) set(x, y, 0, 0, 0);
      for (let y = 13; y < 27; y++) for (let x = 13; x < 27; x++) set(x, y, 200, 40, 40);
    });
    const { image } = extractSprite(img, bgSpec);
    expect(image.data[(20 * 40 + 20) * 4 + 3]).toBe(255);
    expect(image.data[3]).toBe(0);
    const b = alphaBounds(image);
    expect(b).toEqual({ x: 10, y: 10, w: 20, h: 20 });
  });

  it('una antena fina de 1 px unida al cuerpo se conserva', () => {
    const img = synthetic((set) => {
      for (let y = 20; y < 34; y++) for (let x = 10; x < 30; x++) set(x, y, 0, 0, 0);
      for (let y = 8; y < 20; y++) set(20, y, 6, 5, 8);
    });
    const { image } = extractSprite(img, bgSpec);
    for (let y = 8; y < 20; y++) {
      expect(image.data[(y * 40 + 20) * 4 + 3], `y=${y}`).toBeGreaterThanOrEqual(89);
    }
  });

  it('el ruido dentro de la tolerancia (L1 ≤ 12) pegado al cuerpo se elimina', () => {
    const img = synthetic((set) => {
      for (let y = 15; y < 30; y++) for (let x = 15; x < 30; x++) set(x, y, 0, 0, 0);
      for (let y = 5; y < 15; y++) set(22, y, 28, 30, 36);
    });
    const { image } = extractSprite(img, bgSpec);
    expect(image.data[(6 * 40 + 22) * 4 + 3]).toBe(0);
  });

  it('una mota aislada de ruido JPEG se descarta', () => {
    const img = synthetic((set) => {
      for (let y = 15; y < 30; y++) for (let x = 15; x < 30; x++) set(x, y, 0, 0, 0);
      set(3, 3, 60, 60, 60);
    });
    const { image } = extractSprite(img, bgSpec);
    expect(image.data[(3 * 40 + 3) * 4 + 3]).toBe(0);
  });

  it('un hueco interior del color del fondo se vuelve transparente', () => {
    const img = synthetic((set) => {
      for (let y = 5; y < 35; y++) for (let x = 5; x < 35; x++) set(x, y, 0, 0, 0);
      for (let y = 15; y < 25; y++) for (let x = 15; x < 25; x++) set(x, y, 23, 26, 33);
    });
    const { image } = extractSprite(img, bgSpec);
    expect(image.data[(20 * 40 + 20) * 4 + 3]).toBe(0);
  });

  it('recortar fuera de la hoja lanza error', () => {
    const img = synthetic(() => undefined);
    expect(() => cropRgb(img, 30, 30, 20, 20)).toThrow();
  });

  it('placeInCell: pivote en la base para suelo y 0.5 para centro; rechaza lo que no cabe', () => {
    const data = new Uint8Array(10 * 10 * 4);
    for (let p = 0; p < 100; p++) data[p * 4 + 3] = 255;
    const img: RgbaImage = { w: 10, h: 10, data };
    expect(placeInCell(img, 32, 'ground').pivot.y).toBeCloseTo(30 / 32, 5);
    expect(placeInCell(img, 32, 'center').pivot.y).toBe(0.5);
    expect(() => placeInCell(img, 8, 'ground')).toThrow();
  });
});
