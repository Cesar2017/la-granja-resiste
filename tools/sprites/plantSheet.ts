/**
 * Extracción de la hoja de cultivos (`plantas-sprite-cultivos-semillas.png`): 5 plantas × 6 fotogramas
 * (reposo ×2, balanceo ×2, salto, producción con la semilla saliendo) y una fila final con 6 fotogramas
 * de la semilla dorada subiendo hacia el granero. La hoja es RGB opaca sobre un fondo liso oscuro:
 * se pasa a RGBA quitando el fondo por relleno desde el borde (lo cerrado, como los ojos, se conserva)
 * y convirtiendo el resplandor dorado en alfa progresiva. Genera el atlas `plantas_cultivos`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { bleedColor, readRgba } from './walkSheet';
import { encodePng, sha256Of } from './sheetPipeline';
import { alphaBounds, type RgbaImage } from './spriteCore';

export const PlantSheetSchema = z.strictObject({
  id: z.string(),
  source: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.tuple([z.number().int(), z.number().int()]),
  grid: z.strictObject({ cols: z.number().int().positive(), rows: z.number().int().positive() }),
  /** Color liso del fondo (hex) y distancia máxima (por canal) para considerarlo fondo. */
  background: z.strictObject({ color: z.string().regex(/^#[0-9a-fA-F]{6}$/), tolerance: z.number().int().min(0), glowReach: z.number().int().min(0), glowFull: z.number().int().positive(), /** Solo estas filas y columnas llevan resplandor (el resto tiene contornos oscuros que no deben volverse translúcidos). */ glowRows: z.array(z.number().int()).default([]), glowCols: z.array(z.number().int()).default([]), /** Huecos cerrados del color del fondo con al menos estos píxeles también se quitan (p. ej. el hueco entre dos cerezas). 0 = no. */ holeMin: z.number().int().min(0).default(0), /** La hoja ya trae transparencia real (PNG con alfa): se usa tal cual, sin recortar el fondo. */ native: z.boolean().default(false) }),
  fps: z.number().positive(),
  /** Una entrada por fila: nombre de los fotogramas `<prefijo>/<nombre>/NN` y ancla. */
  rows: z.array(z.strictObject({ name: z.string(), prefix: z.string(), pivot: z.enum(['ground', 'center']), /** Columnas de la fila con ancla central (p. ej. el proyectil al final de la fila). No cuentan para el ancla de suelo. */ centerCols: z.array(z.number().int()).default([]) })),
});
export type PlantSheet = z.infer<typeof PlantSheetSchema>;

export const PLANT_MANIFEST_PATH = 'assets-src/manifests/plant-sheet.json';
/** Hojas de plantas v1 que aún se usan: solo la flor de miel (el resto pasó a las hojas v2, ADR-041). */
export const PLANT_MANIFEST_PATHS = ['assets-src/manifests/plant-sheet-distancia.json'] as const;

export function readPlantManifest(root: string, path: string = PLANT_MANIFEST_PATH): PlantSheet {
  const m = PlantSheetSchema.parse(JSON.parse(readFileSync(join(root, path), 'utf8')));
  if (m.rows.length !== m.grid.rows) throw new Error('rows debe tener una entrada por fila de la cuadrícula');
  return m;
}

const GLOW_GOLD = [255, 208, 72] as const;
const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/**
 * Pasa una hoja opaca sobre fondo liso a RGBA. 1) El fondo es todo lo conectado con el borde cuyo color se aleja de
 * `color` menos de `tolerance`. 2) El resplandor dorado pegado al fondo (hasta `glowReach` px) recibe alfa según su
 * distancia al fondo (completa en `glowFull`) y su color se «desmezcla» del fondo. Lo demás queda opaco.
 */
export function keyBackground(rgba: RgbaImage, color: string, tolerance: number, glowReach: number, glowFull: number, inGlowZone: (x: number, y: number) => boolean = () => true, holeMin = 0): RgbaImage {
  const { w, h } = rgba;
  const [br, bg, bb] = hex(color);
  const src = rgba.data;
  const dist = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    dist[p] = Math.max(Math.abs((src[p * 4] ?? 0) - br), Math.abs((src[p * 4 + 1] ?? 0) - bg), Math.abs((src[p * 4 + 2] ?? 0) - bb));
  }
  // 1) fondo conectado con el borde
  const outside = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (p: number): void => {
    if (outside[p] === 0 && (dist[p] ?? 255) <= tolerance) {
      outside[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (stack.length > 0) {
    const p = stack.pop() ?? 0;
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < (h - 1) * w) push(p + w);
  }
  // 1b) huecos cerrados grandes del color del fondo (los ojos y bocas son más pequeños y se conservan)
  if (holeMin > 0) {
    const seen = new Uint8Array(w * h);
    for (let s = 0; s < w * h; s++) {
      if (seen[s] === 1 || outside[s] === 1 || (dist[s] ?? 255) > tolerance) continue;
      const comp: number[] = [s];
      seen[s] = 1;
      for (let i = 0; i < comp.length; i++) {
        const p = comp[i] ?? 0;
        const x = p % w;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < (h - 1) * w ? p + w : -1]) {
          if (q >= 0 && seen[q] === 0 && outside[q] === 0 && (dist[q] ?? 255) <= tolerance) {
            seen[q] = 1;
            comp.push(q);
          }
        }
      }
      if (comp.length >= holeMin) for (const p of comp) outside[p] = 1;
    }
  }
  // 2) resplandor dorado: crece desde el fondo hasta `glowReach` píxeles por píxeles cálidos (r ≥ g·0,8 y b < g)
  const glow = new Uint8Array(w * h);
  const isWarm = (p: number): boolean => {
    const r = src[p * 4] ?? 0;
    const g = src[p * 4 + 1] ?? 0;
    const b = src[p * 4 + 2] ?? 0;
    return r > br + 8 && r >= g * 0.8 && b <= g;
  };
  let frontier: number[] = [];
  for (let p = 0; p < w * h; p++) if (outside[p] === 1) frontier.push(p);
  for (let step = 0; step < glowReach && frontier.length > 0; step++) {
    const next: number[] = [];
    for (const p of frontier) {
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < (h - 1) * w ? p + w : -1]) {
        if (q < 0 || outside[q] === 1 || glow[q] === 1 || !isWarm(q) || !inGlowZone(q % w, Math.floor(q / w))) continue;
        glow[q] = 1;
        next.push(q);
      }
    }
    frontier = next;
  }
  const out = new Uint8Array(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    if (outside[p] === 1) continue;
    let a = 1;
    let r = src[p * 4] ?? 0;
    let g = src[p * 4 + 1] ?? 0;
    let b = src[p * 4 + 2] ?? 0;
    if (glow[p] === 1) {
      // El resplandor es luz sumada sobre un fondo oscuro: sobre un suelo claro queda mejor como oro translúcido que como niebla parda.
      a = Math.pow(Math.max(0, Math.min(1, ((dist[p] ?? 0) - tolerance) / (glowFull - tolerance))), 1.4);
      if (a < 1) {
        r = Math.max(r, GLOW_GOLD[0]);
        g = Math.max(g, GLOW_GOLD[1]);
        b = Math.max(b, GLOW_GOLD[2]);
      }
    }
    out[p * 4] = Math.round(r);
    out[p * 4 + 1] = Math.round(g);
    out[p * 4 + 2] = Math.round(b);
    out[p * 4 + 3] = Math.round(a * 255);
  }
  return { w, h, data: out };
}

export interface PlantExtraction {
  readonly atlas: RgbaImage;
  readonly atlasJson: string;
  readonly frameNames: readonly string[];
}

/** Recorta la ventana de una celda (para medir su contenido). */
function cell(img: RgbaImage, x0: number, y0: number, cw: number, ch: number): RgbaImage {
  const data = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) data.set(img.data.subarray(((y0 + y) * img.w + x0) * 4, ((y0 + y) * img.w + x0 + cw) * 4), y * cw * 4);
  return { w: cw, h: ch, data };
}

/** Pasa la hoja a RGBA, la divide en la cuadrícula y escribe el atlas (la propia hoja limpia) con un pivote común por fila. */
export function extractPlantSheet(sheet: RgbaImage, m: PlantSheet): PlantExtraction {
  const cellW = sheet.w / m.grid.cols;
  const cellH = sheet.h / m.grid.rows;
  const { glowRows, glowCols } = m.background;
  const inGlowZone = (x: number, y: number): boolean => glowRows.includes(Math.floor(y / cellH)) || glowCols.includes(Math.floor(x / cellW));
  const keyed: RgbaImage = m.background.native
    ? { w: sheet.w, h: sheet.h, data: new Uint8Array(sheet.data) }
    : keyBackground(sheet, m.background.color, m.background.tolerance, m.background.glowReach, m.background.glowFull, inGlowZone, m.background.holeMin);
  bleedColor(keyed);
  // bleedColor rellena el color bajo α = 0 (evita halos oscuros al escalar) sin tocar el alfa.
  const cw = Math.floor(sheet.w / m.grid.cols);
  const rowY = (r: number): number => Math.round((r * sheet.h) / m.grid.rows);
  const frames: Record<string, unknown> = {};
  const names: string[] = [];
  m.rows.forEach((row, r) => {
    const y0 = rowY(r);
    const ch = rowY(r + 1) - y0;
    let minX = Infinity;
    let maxX = -1;
    let maxY = -1;
    for (let c = 0; c < m.grid.cols; c++) {
      const b = alphaBounds(cell(keyed, c * cw, y0, cw, ch));
      if (!b) throw new Error(`Fotograma vacío: fila ${row.name}, columna ${c}`);
      if (row.centerCols.includes(c)) continue;
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    const pivot = row.pivot === 'ground' ? { x: Number((((minX + maxX) / 2) / cw).toFixed(5)), y: Number((maxY / ch).toFixed(5)) } : { x: 0.5, y: 0.5 };
    for (let c = 0; c < m.grid.cols; c++) {
      const piv = row.centerCols.includes(c) ? { x: 0.5, y: 0.5 } : pivot;
      const name = `${row.prefix}/${row.name}/${String(c).padStart(2, '0')}`;
      names.push(name);
      frames[name] = {
        frame: { x: c * cw, y: y0, w: cw, h: ch },
        rotated: false,
        trimmed: false,
        sourceSize: { w: cw, h: ch },
        spriteSourceSize: { x: 0, y: 0, w: cw, h: ch },
        pivot: piv,
      };
    }
  });
  const atlasJson =
    JSON.stringify(
      {
        frames,
        meta: { app: 'tools/sprites/extract-plant-sheet.ts', image: `${m.id}.png`, format: 'RGBA8888', size: { w: sheet.w, h: sheet.h }, scale: '1', source: m.source, sourceSha256: m.sha256, fps: m.fps },
      },
      null,
      1,
    ) + '\n';
  return { atlas: keyed, atlasJson, frameNames: names };
}

export async function runPlantExtraction(root: string, manifestPath: string = PLANT_MANIFEST_PATH): Promise<PlantExtraction> {
  const m = readPlantManifest(root, manifestPath);
  const sourcePath = join(root, m.source);
  const actual = sha256Of(sourcePath);
  if (actual !== m.sha256) throw new Error(`El original cambió: sha256 ${actual} ≠ manifiesto ${m.sha256}`);
  const sheet = await readRgba(sourcePath);
  if (sheet.w !== m.size[0] || sheet.h !== m.size[1]) throw new Error(`Tamaño ${sheet.w}×${sheet.h} ≠ ${m.size.join('×')}`);
  const out = extractPlantSheet(sheet, m);
  const atlasDir = join(root, 'public', 'assets', 'atlases');
  const reportDir = join(root, 'reports', 'sprites');
  mkdirSync(atlasDir, { recursive: true });
  mkdirSync(reportDir, { recursive: true });
  const png = await encodePng(out.atlas);
  writeFileSync(join(atlasDir, `${m.id}.png`), png);
  writeFileSync(join(atlasDir, `${m.id}.json`), out.atlasJson);
  const sharp = (await import('sharp')).default;
  for (const [name, color] of [
    ['green', { r: 88, g: 150, b: 60 }],
    ['white', { r: 255, g: 255, b: 255 }],
  ] as const) {
    const flat = await sharp({ create: { width: out.atlas.w, height: out.atlas.h, channels: 3, background: color } }).composite([{ input: png }]).png().toBuffer();
    writeFileSync(join(reportDir, `${m.id}_preview_${name}.png`), flat);
  }
  return out;
}
