import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { sha256Of } from '../../tools/sprites/sheetPipeline';
import { alphaBounds } from '../../tools/sprites/spriteCore';
import {
  WALK_FRAMES,
  WALK_MANIFEST_PATHS,
  bleedColor,
  cropCleanAlpha,
  extractWalkSheet,
  readRgba,
  readWalkManifest,
  type WalkExtraction,
  type WalkSheet,
} from '../../tools/sprites/walkSheet';

const ROOT = process.cwd();

describe.each(WALK_MANIFEST_PATHS)('hoja de ciclos de caminata (%s)', (manifestPath) => {
  let manifest: WalkSheet;
  let out: WalkExtraction;

  beforeAll(async () => {
    manifest = readWalkManifest(ROOT, manifestPath);
    out = await extractWalkSheet(await readRgba(join(ROOT, manifest.source)), manifest);
  });

  it('el original no cambió', () => {
    expect(sha256Of(join(ROOT, manifest.source))).toBe(manifest.sha256);
  });

  it('produce 8 hormigas × 6 fotogramas con nombres <prefijo>/<id>/<NN>', () => {
    expect(out.frames).toHaveLength(manifest.ants.length * WALK_FRAMES);
    expect(out.frames[0]?.name).toBe(`${manifest.framePrefix}/obrera/00`);
    expect(out.frames.at(-1)?.name).toBe(`${manifest.framePrefix}/reina/05`);
    expect(new Set(out.frames.map((f) => f.name)).size).toBe(48);
  });

  it('todos los fotogramas tienen contenido y no tocan el borde de su celda (no hay recortes)', () => {
    for (const f of out.frames) {
      const b = alphaBounds(f.image);
      expect(b, f.name).not.toBeNull();
      if (!b) continue;
      expect(b.w * b.h, f.name).toBeGreaterThan(2000);
      expect(b.x, `${f.name} izquierda`).toBeGreaterThan(0);
      expect(b.y, `${f.name} arriba`).toBeGreaterThan(0);
      expect(b.x + b.w, `${f.name} derecha`).toBeLessThan(f.image.w);
      expect(b.y + b.h, `${f.name} abajo`).toBeLessThan(f.image.h);
    }
  });

  it('el resplandor de alfa bajo desaparece: ningún píxel tenue queda lejos del dibujo sólido', () => {
    for (const f of out.frames) {
      const { w, h, data } = f.image;
      let orphans = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const a = data[(y * w + x) * 4 + 3] ?? 0;
          if (a === 0 || a >= 128) continue;
          let near = false;
          for (let dy = -3; dy <= 3 && !near; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < w && ny < h && (data[(ny * w + nx) * 4 + 3] ?? 0) >= 128) {
                near = true;
                break;
              }
            }
          }
          if (!near) orphans++;
        }
      }
      expect(orphans, f.name).toBeLessThan(20); // algún píxel suelto del reescalado (lanczos) es normal; un resplandor sería de cientos
    }
  });

  it('el registro se conserva: el centro del dibujo no salta entre fotogramas de la misma hormiga', () => {
    for (const ant of manifest.ants) {
      const centers = out.frames
        .filter((f) => f.ant === ant)
        .map((f) => {
          const b = alphaBounds(f.image);
          return b ? b.x + b.w / 2 : 0;
        });
      expect(Math.max(...centers) - Math.min(...centers), ant).toBeLessThan(14);
    }
  });

  it('los pivotes son válidos y la base de la unión de cajas coincide con el pivote', () => {
    for (const ant of manifest.ants) {
      const pv = out.pivots[ant];
      expect(pv, ant).toBeDefined();
      if (!pv) continue;
      expect(pv.x).toBeGreaterThan(0.2);
      expect(pv.x).toBeLessThan(0.8);
      const maxBottom = Math.max(
        ...out.frames.filter((f) => f.ant === ant).map((f) => {
          const b = alphaBounds(f.image);
          return b ? b.y + b.h : 0;
        }),
      );
      expect(pv.y).toBeCloseTo(maxBottom / out.cell.h, 3);
    }
  });

  it('es determinista y los archivos publicados están al día', async () => {
    const again = await extractWalkSheet(await readRgba(join(ROOT, manifest.source)), manifest);
    expect(again.atlasJson).toBe(out.atlasJson);
    expect(readFileSync(join(ROOT, 'public', 'assets', 'atlases', `${manifest.id}.json`), 'utf8')).toBe(out.atlasJson);
    const { data, info } = await sharp(join(ROOT, 'public', 'assets', 'atlases', `${manifest.id}.png`)).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([out.atlas.w, out.atlas.h, 4]);
    expect(Buffer.from(data).equals(Buffer.from(out.atlas.data))).toBe(true);
  });
});

describe('walkSheet: funciones puras', () => {
  const img = (w: number, h: number, alphas: number[]): { w: number; h: number; data: Uint8Array } => {
    const data = new Uint8Array(w * h * 4);
    alphas.forEach((a, p) => {
      data[p * 4] = 200;
      data[p * 4 + 3] = a;
    });
    return { w, h, data };
  };

  it('cropCleanAlpha elimina el resplandor, reescala la rampa y respeta yLimit', () => {
    const src = img(2, 2, [255, 40, 147, 100]);
    const out2 = cropCleanAlpha(src, 0, 0, 2, 2, 40);
    expect([...out2.data].filter((_, i) => i % 4 === 3)).toEqual([255, 0, 127, 71]);
    const limited = cropCleanAlpha(src, 0, 0, 2, 2, 40, 1);
    expect([...limited.data].filter((_, i) => i % 4 === 3)).toEqual([255, 0, 0, 0]);
  });

  it('cropCleanAlpha rellena de transparente fuera de la imagen', () => {
    const src = img(1, 1, [255]);
    const o = cropCleanAlpha(src, -1, -1, 3, 3, 0);
    expect(o.data[(1 * 3 + 1) * 4 + 3]).toBe(255);
    expect(o.data[3]).toBe(0);
  });

  it('bleedColor da a los píxeles transparentes el color del opaco más cercano', () => {
    const src = img(3, 1, [255, 0, 0]);
    bleedColor(src);
    expect(src.data[4]).toBe(200);
    expect(src.data[8]).toBe(200);
    expect(src.data[7]).toBe(0);
  });
});
