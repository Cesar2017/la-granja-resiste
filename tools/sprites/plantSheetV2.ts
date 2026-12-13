/**
 * Extracción de las hojas de plantas «v2» (`assets-src/originals/plantas/**`): una hoja (o dos) por planta, con
 * transparencia real y la cuadrícula que respeta la IA solo a medias. En lugar de cortar por una cuadrícula fija,
 * se DETECTA cada dibujo (componentes conectados del alfa, con una pequeña dilatación para unir chispas y gotas),
 * se asigna a su celda por el centro de su caja y se recorta solo ese dibujo. Así un destello que roza la celda
 * vecina no corta ni contamina a otro fotograma. Cada planta genera su propio atlas recortado y reescalado.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { bleedColor, readRgba } from './walkSheet';
import type { RgbaImage } from './spriteCore';

/** Un tramo de fotogramas de una hoja: `at` = índice lineal de la primera celda (fila × columnas + columna). */
export interface Strip {
  readonly name: string;
  readonly at: number;
  readonly count?: number;
}
export type SheetKind = 'cuerpo' | 'efecto' | 'proyectil';
export interface Layout {
  readonly cols: number;
  readonly rows: number;
  readonly kind: SheetKind;
  readonly strips: readonly Strip[];
}

const row = (r: number, cols = 6): number => r * cols;

/** Distribución conocida de cada tipo de hoja (la misma que pedían los prompts). */
export const LAYOUTS: Readonly<Record<string, Layout>> = {
  // 6×4: reposo sana, ataque sana, reposo dañada, ataque dañada
  disparo1: { cols: 6, rows: 4, kind: 'cuerpo', strips: [{ name: 'reposo', at: row(0) }, { name: 'ataque', at: row(1) }, { name: 'reposo_d', at: row(2) }, { name: 'ataque_d', at: row(3) }] },
  // 6×3: reposo muy dañada, ataque muy dañada, derrota
  disparo2: { cols: 6, rows: 3, kind: 'cuerpo', strips: [{ name: 'reposo_m', at: row(0) }, { name: 'ataque_m', at: row(1) }, { name: 'derrota', at: row(2) }] },
  // cactus: dispara por la boca al frente y hacia arriba
  cactus1: { cols: 6, rows: 4, kind: 'cuerpo', strips: [{ name: 'reposo', at: row(0) }, { name: 'ataque', at: row(1) }, { name: 'ataque_arriba', at: row(2) }, { name: 'reposo_d', at: row(3) }] },
  cactus2: {
    cols: 6,
    rows: 5,
    kind: 'cuerpo',
    strips: [
      { name: 'ataque_d', at: row(0) },
      { name: 'ataque_arriba_d', at: row(1) },
      { name: 'reposo_m', at: row(2) },
      { name: 'ataque_m', at: row(3), count: 3 },
      { name: 'ataque_arriba_m', at: row(3) + 3, count: 3 },
      { name: 'derrota', at: row(4) },
    ],
  },
  // 6×4: reposo, reposo dañada, mecha/armado, restos
  insitu1: { cols: 6, rows: 4, kind: 'cuerpo', strips: [{ name: 'reposo', at: row(0) }, { name: 'reposo_d', at: row(1) }, { name: 'mecha', at: row(2) }, { name: 'restos', at: row(3) }] },
  // 6×2: la explosión (12 fotogramas)
  efecto: { cols: 6, rows: 2, kind: 'efecto', strips: [{ name: 'explosion', at: 0, count: 12 }] },
  // 6×3: reposo, desgaste progresivo, caída/restos
  muro: { cols: 6, rows: 3, kind: 'cuerpo', strips: [{ name: 'reposo', at: row(0) }, { name: 'desgaste', at: row(1) }, { name: 'restos', at: row(2) }] },
  // 6×3: balanceo (12), producir (6)
  semilla: { cols: 6, rows: 3, kind: 'cuerpo', strips: [{ name: 'reposo', at: 0, count: 12 }, { name: 'producir', at: row(2) }] },
  // 6×8: una fila por proyectil (4 de vuelo + 2 de impacto)
  proyectiles: {
    cols: 6,
    rows: 8,
    kind: 'proyectil',
    strips: ['guisante', 'frijol', 'bellota', 'chile', 'cereza', 'miel', 'pua', 'semilla'].flatMap((n, i) => [
      { name: `${n}/vuelo`, at: row(i), count: 4 },
      { name: `${n}/impacto`, at: row(i) + 4, count: 2 },
    ]),
  },
};

export const PlantsV2ManifestSchema = z.strictObject({
  /** Alto (px del atlas) del fotograma de reposo de referencia de cada planta; el tablero lo escala con boardScale. */
  refHeight: z.number().positive(),
  /** Lado máximo (px del atlas) de los fotogramas de efecto. */
  fxMax: z.number().positive(),
  /** Escala común de los proyectiles: el lado mayor de su fotograma más grande queda en estos px. */
  projMax: z.number().positive(),
  pad: z.number().int().min(0),
  atlasWidth: z.number().int().positive(),
  atlases: z.array(
    z.strictObject({
      id: z.string(),
      /** Multiplica refHeight (plantas bajas o muy anchas). */
      heightFactor: z.number().positive().default(1),
      sheets: z.array(z.strictObject({ file: z.string(), layout: z.string() })),
    }),
  ),
});
export type PlantsV2Manifest = z.infer<typeof PlantsV2ManifestSchema>;
export const PLANTS_V2_MANIFEST = 'assets-src/manifests/plantas-v2.json';
export const PLANTS_V2_ROOT = 'assets-src/originals/plantas';

export function readPlantsV2Manifest(root: string): PlantsV2Manifest {
  return PlantsV2ManifestSchema.parse(JSON.parse(readFileSync(join(root, PLANTS_V2_MANIFEST), 'utf8')));
}

// ---------------------------------------------------------------------------------------------------------------
// Detección de dibujos
// ---------------------------------------------------------------------------------------------------------------

export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number; // exclusivo
  readonly y1: number;
}
export interface DetectedFrame {
  /** Celda (fila, columna) a la que pertenece. */
  readonly cellRow: number;
  readonly cellCol: number;
  /** Caja del dibujo en la hoja. */
  readonly box: Box;
  /** Recorte RGBA de solo los píxeles de ese dibujo. */
  readonly image: RgbaImage;
  /** El dibujo invade la celda vecina (aviso, no error). */
  readonly crossesCell: boolean;
}

const ALPHA_MIN = 24;

/** Dilata una máscara con un cuadrado de radio `r` (separable). */
function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    for (let x = 0; x < w; x++) {
      if ((mask[y * w + x] ?? 0) === 1) last = x;
      if (x - last <= r) tmp[y * w + x] = 1;
    }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) {
      if ((mask[y * w + x] ?? 0) === 1) last = x;
      if (last - x <= r) tmp[y * w + x] = 1;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) {
      if ((tmp[y * w + x] ?? 0) === 1) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) {
      if ((tmp[y * w + x] ?? 0) === 1) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

/**
 * Detecta los dibujos de la hoja y los reparte en una cuadrícula `cols × rows`. Lanza si alguna celda queda vacía
 * (dos dibujos pegados se fundieron en uno).
 */
export function detectFrames(sheet: RgbaImage, cols: number, rows: number, joinRadius = 8, mergeAll = false): readonly DetectedFrame[] {
  const { w, h, data } = sheet;
  const solid = new Uint8Array(w * h);
  const any = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const a = data[p * 4 + 3] ?? 0;
    if (a >= ALPHA_MIN) solid[p] = 1;
    if (a > 0) any[p] = 1;
  }
  const grown = dilate(solid, w, h, joinRadius);
  // etiquetado de la máscara dilatada (4 vecinos)
  const label = new Int32Array(w * h);
  let n = 0;
  const comps: { x0: number; y0: number; x1: number; y1: number; area: number }[] = [];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if ((grown[s] ?? 0) === 0 || (label[s] ?? 0) !== 0) continue;
    n++;
    const c = { x0: w, y0: h, x1: -1, y1: -1, area: 0 };
    label[s] = n;
    stack.push(s);
    while (stack.length > 0) {
      const p = stack.pop() ?? 0;
      const x = p % w;
      const y = (p - x) / w;
      if ((solid[p] ?? 0) === 1) {
        c.area++;
        if (x < c.x0) c.x0 = x;
        if (x > c.x1) c.x1 = x;
        if (y < c.y0) c.y0 = y;
        if (y > c.y1) c.y1 = y;
      }
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q >= 0 && (grown[q] ?? 0) === 1 && (label[q] ?? 0) === 0) {
          label[q] = n;
          stack.push(q);
        }
      }
    }
    comps.push(c);
  }
  const cw = w / cols;
  const ch = h / rows;
  const byCell = new Map<number, number[]>();
  comps.forEach((c, i) => {
    if (c.area < 12) return; // motas sueltas
    const cx = (c.x0 + c.x1 + 1) / 2;
    const cy = (c.y0 + c.y1 + 1) / 2;
    const col = Math.min(cols - 1, Math.floor(cx / cw));
    const rw = Math.min(rows - 1, Math.floor(cy / ch));
    const k = rw * cols + col;
    const list = byCell.get(k) ?? [];
    list.push(i + 1);
    byCell.set(k, list);
  });
  const out: DetectedFrame[] = [];
  for (let k = 0; k < cols * rows; k++) {
    const ids = byCell.get(k);
    const cellRow = Math.floor(k / cols);
    const cellCol = k % cols;
    if (!ids) throw new Error(`Celda vacía: fila ${cellRow + 1}, columna ${cellCol + 1}`);
    // Si hay varios dibujos en la celda, el principal es el mayor; los demás (chispas, gotas) se unen solo si son pequeños.
    const sizes = ids.map((id) => comps[id - 1]?.area ?? 0);
    const biggest = Math.max(...sizes);
    const keep = mergeAll ? ids : ids.filter((id, i) => (sizes[i] ?? 0) >= biggest * 0.02);
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    const keepSet = new Set(keep);
    for (const id of keep) {
      const c = comps[id - 1];
      if (!c) continue;
      x0 = Math.min(x0, c.x0);
      y0 = Math.min(y0, c.y0);
      x1 = Math.max(x1, c.x1);
      y1 = Math.max(y1, c.y1);
    }
    // el recorte incluye el halo translúcido: se amplía por el radio de unión
    x0 = Math.max(0, x0 - joinRadius);
    y0 = Math.max(0, y0 - joinRadius);
    x1 = Math.min(w - 1, x1 + joinRadius);
    y1 = Math.min(h - 1, y1 + joinRadius);
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const buf = new Uint8Array(bw * bh * 4);
    let minX = bw;
    let minY = bh;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const p = (y0 + y) * w + (x0 + x);
        if ((any[p] ?? 0) === 0 || !keepSet.has(label[p] ?? 0)) continue;
        buf.set(data.subarray(p * 4, p * 4 + 4), (y * bw + x) * 4);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) throw new Error(`Celda sin píxeles visibles: fila ${cellRow + 1}, columna ${cellCol + 1}`);
    // ajusta a la caja realmente ocupada
    const tw = maxX - minX + 1;
    const th = maxY - minY + 1;
    const tight = new Uint8Array(tw * th * 4);
    for (let y = 0; y < th; y++) tight.set(buf.subarray(((minY + y) * bw + minX) * 4, ((minY + y) * bw + minX + tw) * 4), y * tw * 4);
    const box: Box = { x0: x0 + minX, y0: y0 + minY, x1: x0 + minX + tw, y1: y0 + minY + th };
    const crossesCell = box.x0 < cellCol * cw - 1 || box.x1 > (cellCol + 1) * cw + 1 || box.y0 < cellRow * ch - 1 || box.y1 > (cellRow + 1) * ch + 1;
    out.push({ cellRow, cellCol, box, image: { w: tw, h: th, data: tight }, crossesCell });
  }
  return out;
}

/** Prueba radios de unión decrecientes: si dos dibujos pegados se funden con el grande, se separa con uno menor. */
export function detectWithFallback(sheet: RgbaImage, cols: number, rows: number, label: string, mergeAll = false): readonly DetectedFrame[] {
  let last = '';
  for (const r of [8, 5, 3, 2, 1]) {
    try {
      return detectFrames(sheet, cols, rows, r, mergeAll);
    } catch (e) {
      last = (e as Error).message;
    }
  }
  throw new Error(`${label}: ${last}`);
}

const median = (v: readonly number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
};

// ---------------------------------------------------------------------------------------------------------------
// Atlas
// ---------------------------------------------------------------------------------------------------------------

interface OutFrame {
  readonly name: string;
  readonly image: RgbaImage; // ya escalada
  /** Tamaño virtual de la celda escalada y posición del recorte dentro de ella. */
  readonly source: { w: number; h: number };
  readonly offset: { x: number; y: number };
  readonly pivot: { x: number; y: number };
}

async function resize(img: RgbaImage, k: number): Promise<RgbaImage> {
  const nw = Math.max(1, Math.round(img.w * k));
  const nh = Math.max(1, Math.round(img.h * k));
  if (Math.abs(k - 1) < 1e-3) return img;
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(Buffer.from(img.data), { raw: { width: img.w, height: img.h, channels: 4 } })
    .resize(nw, nh, { kernel: 'lanczos3', fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8Array(data) };
}

export interface AtlasReport {
  readonly id: string;
  readonly frames: number;
  readonly width: number;
  readonly height: number;
  readonly crossing: readonly string[];
  readonly sources: readonly { file: string; sha256: string }[];
}

export interface AtlasOutput {
  readonly image: RgbaImage;
  readonly json: string;
  readonly report: AtlasReport;
  readonly frameNames: readonly string[];
}

/** Coloca los fotogramas en estanterías (de más alto a más bajo) dentro de un ancho fijo. */
function pack(frames: readonly OutFrame[], width: number, pad: number): { placed: { f: OutFrame; x: number; y: number }[]; height: number } {
  const order = [...frames].sort((a, b) => b.image.h - a.image.h || a.name.localeCompare(b.name));
  const placed: { f: OutFrame; x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const f of order) {
    const fw = f.image.w + pad * 2;
    const fh = f.image.h + pad * 2;
    if (x + fw > width) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    placed.push({ f, x: x + pad, y: y + pad });
    x += fw;
    shelf = Math.max(shelf, fh);
  }
  return { placed, height: y + shelf };
}

export async function buildAtlas(root: string, m: PlantsV2Manifest, entry: PlantsV2Manifest['atlases'][number]): Promise<AtlasOutput> {
  const frames: OutFrame[] = [];
  const crossing: string[] = [];
  const sources: { file: string; sha256: string }[] = [];
  let bodyK: number | null = null;
  let bodyRefH = 0;
  for (const sheetRef of entry.sheets) {
    const layout = LAYOUTS[sheetRef.layout];
    if (!layout) throw new Error(`Distribución desconocida: ${sheetRef.layout}`);
    const path = join(root, PLANTS_V2_ROOT, sheetRef.file);
    sources.push({ file: sheetRef.file, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') });
    const sheet = await readRgba(path);

    const det = detectWithFallback(sheet, layout.cols, layout.rows, sheetRef.file, layout.kind !== 'cuerpo');
    const cw = sheet.w / layout.cols;
    const ch = sheet.h / layout.rows;
    for (const d of det) if (d.crossesCell) crossing.push(`${sheetRef.file}: fila ${d.cellRow + 1}, columna ${d.cellCol + 1}`);
    const at = (strip: Strip, i: number): DetectedFrame => {
      const f = det[strip.at + i];
      if (!f) throw new Error(`${sheetRef.file}: el tramo ${strip.name} se sale de la hoja`);
      return f;
    };
    let k: number;
    if (layout.kind === 'cuerpo') {
      // La escala sale del alto mediano del primer tramo (reposo) de la PRIMERA hoja de la planta; las demás hojas se igualan a él.
      const first = layout.strips[0];
      if (!first) throw new Error('layout sin tramos');
      const refH = median(Array.from({ length: first.count ?? layout.cols }, (_, i) => at(first, i).image.h));
      if (bodyK === null) {
        bodyK = (m.refHeight * entry.heightFactor) / refH;
        bodyRefH = refH;
      }
      k = bodyK * (bodyRefH / refH);
    } else if (layout.kind === 'efecto') {
      const maxDim = Math.max(...det.map((d) => Math.max(d.image.w, d.image.h)));
      k = m.fxMax / maxDim;
    } else {
      const maxDim = Math.max(...det.map((d) => Math.max(d.image.w, d.image.h)));
      k = m.projMax / maxDim;
    }
    // Suelo común de la hoja (cuerpos): alto mediano de los pies y desplazamiento horizontal mediano respecto al centro de celda.
    let groundY = ch / 2;
    let dx = 0;
    if (layout.kind === 'cuerpo') {
      groundY = median(det.map((d) => d.box.y1 - d.cellRow * ch));
      dx = median(det.map((d) => (d.box.x0 + d.box.x1) / 2 - (d.cellCol + 0.5) * cw));
    }
    for (const strip of layout.strips) {
      const count = strip.count ?? layout.cols;
      for (let i = 0; i < count; i++) {
        const d = at(strip, i);
        const scaled = await resize(d.image, k);
        bleedColor(scaled);
        const cellX = d.cellCol * cw;
        const cellY = d.cellRow * ch;
        const sw = Math.round(cw * k);
        const sh = Math.round(ch * k);
        const pivot = layout.kind === 'cuerpo' ? { x: ((d.cellCol + 0.5) * cw + dx - cellX) / cw, y: groundY / ch } : { x: 0.5, y: 0.5 };
        frames.push({
          name: `${strip.name}/${String(i).padStart(2, '0')}`,
          image: scaled,
          source: { w: sw, h: sh },
          offset: { x: Math.round((d.box.x0 - cellX) * k), y: Math.round((d.box.y0 - cellY) * k) },
          pivot,
        });
      }
    }
  }
  const { placed, height } = pack(frames, m.atlasWidth, m.pad);
  let aw = 0;
  for (const p of placed) aw = Math.max(aw, p.x + p.f.image.w + m.pad);
  const atlasW = Math.max(aw, 1);
  const data = new Uint8Array(atlasW * height * 4);
  const json: Record<string, unknown> = {};
  for (const { f, x, y } of placed) {
    for (let r = 0; r < f.image.h; r++) data.set(f.image.data.subarray(r * f.image.w * 4, (r + 1) * f.image.w * 4), ((y + r) * atlasW + x) * 4);
    json[f.name] = {
      frame: { x, y, w: f.image.w, h: f.image.h },
      rotated: false,
      trimmed: true,
      sourceSize: { w: f.source.w, h: f.source.h },
      spriteSourceSize: { x: f.offset.x, y: f.offset.y, w: f.image.w, h: f.image.h },
      pivot: { x: Number(f.pivot.x.toFixed(5)), y: Number(f.pivot.y.toFixed(5)) },
    };
  }
  const names = frames.map((f) => f.name).sort();
  const sortedJson: Record<string, unknown> = {};
  for (const n of names) sortedJson[n] = json[n];
  const atlasJson = JSON.stringify({ frames: sortedJson, meta: { app: 'tools/sprites/extract-plants-v2.ts', image: `${entry.id}.webp`, format: 'RGBA8888', size: { w: atlasW, h: height }, scale: '1', sources } }, null, 1) + '\n';
  return { image: { w: atlasW, h: height, data }, json: atlasJson, frameNames: names, report: { id: entry.id, frames: frames.length, width: atlasW, height, crossing, sources } };
}

export async function runPlantsV2(root: string, only?: string): Promise<readonly AtlasReport[]> {
  const m = readPlantsV2Manifest(root);
  const atlasDir = join(root, 'public', 'assets', 'atlases');
  mkdirSync(atlasDir, { recursive: true });
  const reports: AtlasReport[] = [];
  for (const entry of m.atlases) {
    if (only && entry.id !== only) continue;
    const out = await buildAtlas(root, m, entry);
    const sharp = (await import('sharp')).default;
    const webp = await sharp(Buffer.from(out.image.data), { raw: { width: out.image.w, height: out.image.h, channels: 4 } })
      .webp({ quality: 90, alphaQuality: 95, effort: 6 })
      .toBuffer();
    writeFileSync(join(atlasDir, `${entry.id}.webp`), webp);
    writeFileSync(join(atlasDir, `${entry.id}.json`), out.json);
    reports.push(out.report);
  }
  return reports;
}
