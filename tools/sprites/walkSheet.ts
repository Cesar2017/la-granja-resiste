/**
 * Extracción de la hoja de ciclos de caminata (`ants-sprints-tipos.png`): 8 tipos de hormiga × 6 fotogramas,
 * PNG RGBA con un resplandor de alfa bajo alrededor de cada dibujo. Genera el atlas `ants_walk`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { encodePng, sha256Of } from './sheetPipeline';
import { alphaBounds, type RgbaImage } from './spriteCore';

export const WalkSheetSchema = z.strictObject({
  id: z.string(),
  source: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.tuple([z.number().int(), z.number().int()]),
  alphaCutoff: z.number().int().min(0).max(254),
  scale: z.number().positive().max(1),
  /** Prefijo de los nombres de fotograma: `<prefijo>/<hormiga>/NN`. */
  framePrefix: z.string().default('antwalk'),
  /**
   * `grid`: ventana fija por columna y fila (hojas con huecos entre filas). `components`: cada hormiga se aísla por
   * componente conexo (hojas cuyas filas se tocan); no usa `window`, `colLeft`, `rowTop` ni los márgenes.
   */
  layout: z.enum(['grid', 'components']).default('grid'),
  components: z
    .strictObject({
      /** α mínima de los píxeles que definen el cuerpo de la hormiga. */
      threshold: z.number().int().min(1).max(255),
      /** Área mínima (píxeles) de un componente para contar como hormiga. */
      minArea: z.number().int().positive(),
      /** Margen (píxeles de la hoja) alrededor de la unión de cajas. */
      margin: z.number().int().min(0),
      /** Alcance del resplandor adjudicado a cada hormiga (píxeles). */
      glowReach: z.number().int().min(0),
    })
    .optional(),
  window: z.tuple([z.number().int().positive(), z.number().int().positive()]).default([1, 1]),
  colLeft: z.array(z.number().int()).default([]),
  colMargin: z.number().int().default(0),
  rowTop: z.array(z.number().int()).default([]),
  rowMargin: z.number().int().default(0),
  fps: z.number().positive(),
  ants: z.array(z.string()),
});
export type WalkSheet = z.infer<typeof WalkSheetSchema>;

export const WALK_MANIFEST_PATH = 'assets-src/manifests/walk-sheet-sources.json';

/** Manifiestos de hojas de caminata: la normal y la versión «feroz». */
export const WALK_MANIFEST_PATHS = [WALK_MANIFEST_PATH, 'assets-src/manifests/walk-sheet-fiero.json'] as const;

export function readWalkManifest(root: string, path: string = WALK_MANIFEST_PATH): WalkSheet {
  const m = WalkSheetSchema.parse(JSON.parse(readFileSync(join(root, path), 'utf8')));
  if (m.layout === 'grid') {
    if (m.ants.length !== m.rowTop.length) throw new Error('ants y rowTop deben tener la misma longitud');
    if (m.colLeft.length !== 6) throw new Error('colLeft debe tener 6 columnas');
  }
  return m;
}

export async function readRgba(path: string): Promise<RgbaImage> {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
}

/** Copia una ventana (rellena con transparente fuera de la imagen) y recorta el resplandor: α < cutoff → 0 y rampa. */
export function cropCleanAlpha(
  src: RgbaImage,
  x0: number,
  y0: number,
  w: number,
  h: number,
  cutoff: number,
  /** Fila de origen (exclusiva) desde la que se ignora todo: evita que entre la cabecera de la fila siguiente. */
  yLimit = src.h,
): RgbaImage {
  const out = new Uint8Array(w * h * 4);
  const span = 255 - cutoff;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = x0 + x;
      const sy = y0 + y;
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h || sy >= yLimit) continue;
      const si = (sy * src.w + sx) * 4;
      const a = src.data[si + 3] ?? 0;
      if (a <= cutoff) continue;
      const di = (y * w + x) * 4;
      out[di] = src.data[si] ?? 0;
      out[di + 1] = src.data[si + 1] ?? 0;
      out[di + 2] = src.data[si + 2] ?? 0;
      out[di + 3] = Math.round(((a - cutoff) / span) * 255);
    }
  }
  return { w, h, data: out };
}

/** Sangrado de color bajo α = 0 desde el vecino opaco más cercano (evita halos al escalar). */
export function bleedColor(img: RgbaImage): void {
  const { w, h, data } = img;
  const filled = new Uint8Array(w * h);
  let queue: number[] = [];
  for (let p = 0; p < w * h; p++) {
    if ((data[p * 4 + 3] ?? 0) > 0) {
      filled[p] = 1;
      queue.push(p);
    }
  }
  while (queue.length > 0) {
    const next: number[] = [];
    for (const p of queue) {
      const px = p % w;
      const py = (p - px) / w;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = px + dx;
        const ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (filled[q] === 0) {
          filled[q] = 1;
          data[q * 4] = data[p * 4] ?? 0;
          data[q * 4 + 1] = data[p * 4 + 1] ?? 0;
          data[q * 4 + 2] = data[p * 4 + 2] ?? 0;
          next.push(q);
        }
      }
    }
    queue = next;
  }
}

async function resizeRgba(img: RgbaImage, w: number, h: number): Promise<RgbaImage> {
  const { data, info } = await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
    raw: { width: img.w, height: img.h, channels: 4 },
  })
    .resize(w, h, { kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
}

export const WALK_FRAMES = 6;

export interface WalkFrame {
  readonly name: string;
  readonly ant: string;
  readonly index: number;
  readonly image: RgbaImage;
}

export interface WalkExtraction {
  readonly cell: { readonly w: number; readonly h: number };
  readonly frames: readonly WalkFrame[];
  /** Pivote normalizado por hormiga (el mismo para sus 6 fotogramas: conserva el registro). */
  readonly pivots: Readonly<Record<string, { x: number; y: number }>>;
  readonly atlas: RgbaImage;
  readonly atlasJson: string;
}

interface Component {
  readonly label: number;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly area: number;
}

/** Componentes conexos (4 vecinos) de los píxeles con α ≥ `threshold`. Etiquetas desde 1; 0 = fondo. */
function labelComponents(sheet: RgbaImage, threshold: number, minArea: number): { labels: Int32Array; comps: Component[] } {
  const { w, h, data } = sheet;
  const labels = new Int32Array(w * h);
  const comps: Component[] = [];
  const stack = new Int32Array(w * h);
  let next = 1;
  for (let start = 0; start < w * h; start++) {
    if (labels[start] !== 0 || (data[start * 4 + 3] ?? 0) < threshold) continue;
    let sp = 0;
    stack[sp++] = start;
    labels[start] = next;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let area = 0;
    while (sp > 0) {
      const p = stack[--sp] ?? 0;
      const x = p % w;
      const y = (p - x) / w;
      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0 || labels[q] !== 0 || (data[q * 4 + 3] ?? 0) < threshold) continue;
        labels[q] = next;
        stack[sp++] = q;
      }
    }
    comps.push({ label: next, minX, minY, maxX, maxY, area });
    next++;
  }
  return { labels, comps: comps.filter((c) => c.area >= minArea) };
}

/**
 * Reparte el resplandor (α bajo) entre las hormigas más cercanas: crece desde los componentes opacos hasta `reach`
 * píxeles por los píxeles con α > cutoff. Un píxel con resplandor queda en la hormiga a la que llegó primero.
 */
function assignGlow(sheet: RgbaImage, labels: Int32Array, cutoff: number, reach: number): Int32Array {
  const { w, h, data } = sheet;
  const owner = Int32Array.from(labels);
  let frontier: number[] = [];
  for (let p = 0; p < w * h; p++) if ((owner[p] ?? 0) > 0) frontier.push(p);
  for (let step = 0; step < reach && frontier.length > 0; step++) {
    const claimed: Array<[number, number]> = [];
    for (const p of frontier) {
      const x = p % w;
      const y = (p - x) / w;
      const label = owner[p] ?? 0;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0 || (owner[q] ?? 0) !== 0 || (data[q * 4 + 3] ?? 0) <= cutoff) continue;
        claimed.push([q, label]);
      }
    }
    // Se adjudica al final de cada paso: si dos hormigas llegan a la vez, gana la primera en orden de aparición.
    const nextFrontier: number[] = [];
    for (const [q, label] of claimed) {
      if ((owner[q] ?? 0) !== 0) continue;
      owner[q] = label;
      nextFrontier.push(q);
    }
    frontier = nextFrontier;
  }
  return owner;
}

/** Ordena los componentes en filas de `cols` (por centro vertical) y cada fila de izquierda a derecha. */
function arrangeComponents(comps: readonly Component[], rows: number, cols: number): Component[][] {
  if (comps.length !== rows * cols) throw new Error(`Se esperaban ${rows * cols} hormigas y hay ${comps.length} componentes`);
  const byY = [...comps].sort((a, b) => a.minY + a.maxY - (b.minY + b.maxY));
  const out: Component[][] = [];
  for (let r = 0; r < rows; r++) out.push(byY.slice(r * cols, (r + 1) * cols).sort((a, b) => a.minX + a.maxX - (b.minX + b.maxX)));
  return out;
}

function sliceWindow(sheet: RgbaImage, owner: Int32Array, label: number, x0: number, y0: number, w: number, h: number, cutoff: number): RgbaImage {
  const out = new Uint8Array(w * h * 4);
  const span = 255 - cutoff;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = x0 + x;
      const sy = y0 + y;
      if (sx < 0 || sy < 0 || sx >= sheet.w || sy >= sheet.h) continue;
      const sp = sy * sheet.w + sx;
      if ((owner[sp] ?? 0) !== label) continue;
      const a = sheet.data[sp * 4 + 3] ?? 0;
      if (a <= cutoff) continue;
      const di = (y * w + x) * 4;
      out[di] = sheet.data[sp * 4] ?? 0;
      out[di + 1] = sheet.data[sp * 4 + 1] ?? 0;
      out[di + 2] = sheet.data[sp * 4 + 2] ?? 0;
      out[di + 3] = Math.round(((a - cutoff) / span) * 255);
    }
  }
  return { w, h, data: out };
}

interface CroppedRows {
  readonly rows: RgbaImage[][];
  readonly cw: number;
  readonly ch: number;
}

async function cropGridRows(sheet: RgbaImage, m: WalkSheet): Promise<CroppedRows> {
  const [ww, wh] = m.window;
  const cw = Math.round(ww * m.scale);
  const ch = Math.round(wh * m.scale);
  const rows: RgbaImage[][] = [];
  for (let r = 0; r < m.ants.length; r++) {
    const y0 = (m.rowTop[r] ?? 0) - m.rowMargin;
    const nextTop = m.rowTop[r + 1];
    const yLimit = nextTop === undefined ? sheet.h : nextTop - m.rowMargin;
    const row: RgbaImage[] = [];
    for (let c = 0; c < WALK_FRAMES; c++) {
      const x0 = (m.colLeft[c] ?? 0) - m.colMargin;
      const clean = cropCleanAlpha(sheet, x0, y0, ww, wh, m.alphaCutoff, yLimit);
      bleedColor(clean);
      row.push(m.scale === 1 ? clean : await resizeRgba(clean, cw, ch));
    }
    rows.push(row);
  }
  return { rows, cw, ch };
}

/** Hojas cuyas filas se tocan: cada hormiga se aísla por componente conexo (`layout: "components"`). */
async function cropComponentRows(sheet: RgbaImage, m: WalkSheet): Promise<CroppedRows> {
  const opts = m.components;
  if (!opts) throw new Error('layout "components" requiere el campo "components"');
  const { labels, comps } = labelComponents(sheet, opts.threshold, opts.minArea);
  const grid = arrangeComponents(comps, m.ants.length, WALK_FRAMES);
  const owner = assignGlow(sheet, labels, m.alphaCutoff, opts.glowReach);
  // Registro común: una columna y una fila de referencia para toda la hoja (conserva el balanceo entre fotogramas).
  const colLeft = Array.from({ length: WALK_FRAMES }, (_, c) => Math.min(...grid.map((row) => row[c]?.minX ?? Infinity)));
  const rowTop = grid.map((row) => Math.min(...row.map((k) => k.minY)));
  let ww = 0;
  let wh = 0;
  grid.forEach((row, r) =>
    row.forEach((k, c) => {
      ww = Math.max(ww, k.maxX + 1 - (colLeft[c] ?? 0));
      wh = Math.max(wh, k.maxY + 1 - (rowTop[r] ?? 0));
    }),
  );
  ww += 2 * opts.margin;
  wh += 2 * opts.margin;
  const cw = Math.round(ww * m.scale);
  const ch = Math.round(wh * m.scale);
  const rows: RgbaImage[][] = [];
  for (let r = 0; r < grid.length; r++) {
    const row: RgbaImage[] = [];
    for (let c = 0; c < WALK_FRAMES; c++) {
      const k = grid[r]?.[c];
      if (!k) throw new Error('fila incompleta');
      const clean = sliceWindow(sheet, owner, k.label, (colLeft[c] ?? 0) - opts.margin, (rowTop[r] ?? 0) - opts.margin, ww, wh, m.alphaCutoff);
      bleedColor(clean);
      row.push(m.scale === 1 ? clean : await resizeRgba(clean, cw, ch));
    }
    rows.push(row);
  }
  return { rows, cw, ch };
}

export async function extractWalkSheet(sheet: RgbaImage, m: WalkSheet): Promise<WalkExtraction> {
  const { rows, cw, ch } = m.layout === 'components' ? await cropComponentRows(sheet, m) : await cropGridRows(sheet, m);
  const frames: WalkFrame[] = [];
  const pivots: Record<string, { x: number; y: number }> = {};

  for (let r = 0; r < m.ants.length; r++) {
    const ant = m.ants[r] ?? '';
    const row = rows[r] ?? [];
    // Pivote común de la fila: centro horizontal y base de la unión de cajas de sus fotogramas.
    let minX = Infinity;
    let maxX = -1;
    let maxY = -1;
    for (const img of row) {
      const b = alphaBounds(img);
      if (!b) throw new Error(`Fotograma vacío en la fila ${ant}`);
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    pivots[ant] = { x: Number((((minX + maxX) / 2) / cw).toFixed(5)), y: Number((maxY / ch).toFixed(5)) };
    row.forEach((image, c) => frames.push({ name: `${m.framePrefix}/${ant}/${String(c).padStart(2, '0')}`, ant, index: c, image }));
  }

  const aw = WALK_FRAMES * cw;
  const ah = m.ants.length * ch;
  const atlasData = new Uint8Array(aw * ah * 4);
  const hash: Record<string, unknown> = {};
  frames.forEach((f) => {
    const ox = f.index * cw;
    const oy = m.ants.indexOf(f.ant) * ch;
    for (let y = 0; y < ch; y++) {
      atlasData.set(f.image.data.subarray(y * cw * 4, (y + 1) * cw * 4), ((oy + y) * aw + ox) * 4);
    }
    hash[f.name] = {
      frame: { x: ox, y: oy, w: cw, h: ch },
      rotated: false,
      trimmed: false,
      sourceSize: { w: cw, h: ch },
      spriteSourceSize: { x: 0, y: 0, w: cw, h: ch },
      pivot: pivots[f.ant],
    };
  });
  const atlasJson =
    JSON.stringify(
      {
        frames: hash,
        meta: {
          app: 'tools/sprites/extract-walk-sheet.ts',
          image: `${m.id}.png`,
          format: 'RGBA8888',
          size: { w: aw, h: ah },
          scale: '1',
          source: m.source,
          sourceSha256: m.sha256,
          fps: m.fps,
        },
      },
      null,
      1,
    ) + '\n';
  return { cell: { w: cw, h: ch }, frames, pivots, atlas: { w: aw, h: ah, data: atlasData }, atlasJson };
}

export async function runWalkExtraction(root: string, manifestPath: string = WALK_MANIFEST_PATH): Promise<WalkExtraction> {
  const m = readWalkManifest(root, manifestPath);
  const sourcePath = join(root, m.source);
  const actual = sha256Of(sourcePath);
  if (actual !== m.sha256) throw new Error(`El original cambió: sha256 ${actual} ≠ manifiesto ${m.sha256}`);
  const sheet = await readRgba(sourcePath);
  if (sheet.w !== m.size[0] || sheet.h !== m.size[1]) throw new Error(`Tamaño ${sheet.w}×${sheet.h} ≠ ${m.size.join('×')}`);
  const out = await extractWalkSheet(sheet, m);

  const atlasDir = join(root, 'public', 'assets', 'atlases');
  const reportDir = join(root, 'reports', 'sprites');
  mkdirSync(atlasDir, { recursive: true });
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(join(atlasDir, `${m.id}.png`), await encodePng(out.atlas));
  writeFileSync(join(atlasDir, `${m.id}.json`), out.atlasJson);
  const png = await encodePng(out.atlas);
  for (const [name, color] of [
    ['green', { r: 88, g: 150, b: 60 }],
    ['white', { r: 255, g: 255, b: 255 }],
  ] as const) {
    const flat = await sharp({ create: { width: out.atlas.w, height: out.atlas.h, channels: 3, background: color } })
      .composite([{ input: png }])
      .png()
      .toBuffer();
    writeFileSync(join(reportDir, `${m.id}_preview_${name}.png`), flat);
  }
  return out;
}
