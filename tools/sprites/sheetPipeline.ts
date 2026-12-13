/**
 * Orquestación de la extracción de la hoja base (usa sharp solo para E/S de imágenes).
 * Lee `assets-src/manifests/sprite-sources.json`, escribe en `public/assets/atlases` y `reports/sprites`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import {
  alphaBounds,
  cropRgb,
  extractSprite,
  parseHexColor,
  placeInCell,
  qaSprite,
  type BackgroundSpec,
  type QaReport,
  type RgbaImage,
  type RgbImage,
} from './spriteCore';

const Box = z.tuple([z.number().int(), z.number().int(), z.number().int().positive(), z.number().int().positive()]);

export const SpriteSourcesSchema = z.strictObject({
  id: z.string(),
  source: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.tuple([z.number().int(), z.number().int()]),
  background: z.strictObject({
    mode: z.literal('flat-flood'),
    color: z.string(),
    tolerance: z.number().int().min(0),
    unmixBand: z.number().int().min(1),
    protectThin: z.boolean(),
  }),
  excludeRows: z.array(z.number().int()),
  cell: z.number().int().positive(),
  margin: z.number().int().min(0),
  sprites: z.array(
    z.strictObject({
      frame: z.string().regex(/^(obj|ant|ui\/power|scene)\/[a-z0-9_]+$/),
      box: Box,
      pivot: z.enum(['ground', 'center']),
      facing: z.enum(['left', 'right']).optional(),
      edgeClipped: z.boolean().optional(),
    }),
  ),
});
export type SpriteSources = z.infer<typeof SpriteSourcesSchema>;

export const MANIFEST_PATH = 'assets-src/manifests/sprite-sources.json';
export const ATLAS_COLUMNS = 6;

export function readManifest(root: string): SpriteSources {
  return SpriteSourcesSchema.parse(JSON.parse(readFileSync(join(root, MANIFEST_PATH), 'utf8')));
}

export function sha256Of(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export async function readSheet(path: string): Promise<RgbImage> {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) throw new Error(`Se esperaban 3 canales, hay ${info.channels}`);
  return { w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
}

export function backgroundOf(m: SpriteSources): BackgroundSpec {
  return {
    color: parseHexColor(m.background.color),
    tolerance: m.background.tolerance,
    unmixBand: m.background.unmixBand,
    protectThin: m.background.protectThin,
  };
}

export interface FrameResult {
  readonly frame: string;
  readonly cellImage: RgbaImage;
  readonly pivot: { readonly x: number; readonly y: number };
  readonly qa: QaReport;
  readonly edgeClipped: boolean;
  readonly isAnt: boolean;
}

export interface ExtractionOutput {
  readonly frames: readonly FrameResult[];
  readonly atlas: RgbaImage;
  readonly atlasJson: string;
}

/** Caja de recorte = caja medida + margen, sin salir de la hoja ni de las filas excluidas. */
export function cropBoxFor(
  m: SpriteSources,
  box: readonly [number, number, number, number],
): readonly [number, number, number, number] {
  const minY = m.excludeRows.length === 0 ? 0 : Math.max(...m.excludeRows) + 1;
  const x0 = Math.max(0, box[0] - m.margin);
  const y0 = Math.max(minY, box[1] - m.margin);
  const x1 = Math.min(m.size[0], box[0] + box[2] + m.margin);
  const y1 = Math.min(m.size[1], box[1] + box[3] + m.margin);
  return [x0, y0, x1 - x0, y1 - y0];
}

export function extractAll(sheet: RgbImage, m: SpriteSources): ExtractionOutput {
  const bg = backgroundOf(m);
  const frames: FrameResult[] = [];
  for (const s of m.sprites) {
    const [cx, cy, cw, ch] = cropBoxFor(m, s.box);
    const crop = cropRgb(sheet, cx, cy, cw, ch);
    const { image } = extractSprite(crop, bg);
    const qa = qaSprite(crop, image, bg);
    const placed = placeInCell(image, m.cell, s.pivot);
    frames.push({
      frame: s.frame,
      cellImage: placed.image,
      pivot: placed.pivot,
      qa,
      edgeClipped: s.edgeClipped === true,
      isAnt: s.frame.startsWith('ant/'),
    });
  }

  const rows = Math.ceil(frames.length / ATLAS_COLUMNS);
  const aw = ATLAS_COLUMNS * m.cell;
  const ah = rows * m.cell;
  const atlasData = new Uint8Array(aw * ah * 4);
  const hash: Record<string, unknown> = {};
  frames.forEach((f, i) => {
    const ox = (i % ATLAS_COLUMNS) * m.cell;
    const oy = Math.floor(i / ATLAS_COLUMNS) * m.cell;
    for (let y = 0; y < m.cell; y++) {
      const from = y * m.cell * 4;
      atlasData.set(f.cellImage.data.subarray(from, from + m.cell * 4), ((oy + y) * aw + ox) * 4);
    }
    const b = alphaBounds(f.cellImage);
    hash[f.frame] = {
      frame: { x: ox, y: oy, w: m.cell, h: m.cell },
      rotated: false,
      trimmed: false,
      sourceSize: { w: m.cell, h: m.cell },
      spriteSourceSize: { x: 0, y: 0, w: m.cell, h: m.cell },
      pivot: { x: f.pivot.x, y: Number(f.pivot.y.toFixed(5)) },
      content: b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null,
      ...(f.edgeClipped ? { edgeClipped: true } : {}),
    };
  });
  const atlasJson =
    JSON.stringify(
      {
        frames: hash,
        meta: {
          app: 'tools/sprites/extract-sheet.ts',
          image: `${m.id}.png`,
          format: 'RGBA8888',
          size: { w: aw, h: ah },
          scale: '1',
          source: m.source,
          sourceSha256: m.sha256,
        },
      },
      null,
      1,
    ) + '\n';
  return { frames, atlas: { w: aw, h: ah, data: atlasData }, atlasJson };
}

export async function encodePng(img: RgbaImage): Promise<Buffer> {
  return sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
    raw: { width: img.w, height: img.h, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Vista previa: el atlas compuesto sobre un color plano. */
export async function previewOn(atlas: RgbaImage, color: { r: number; g: number; b: number }): Promise<Buffer> {
  const png = await encodePng(atlas);
  return sharp({ create: { width: atlas.w, height: atlas.h, channels: 3, background: color } })
    .composite([{ input: png }])
    .png()
    .toBuffer();
}

export async function runExtraction(root: string): Promise<ExtractionOutput> {
  const m = readManifest(root);
  const sourcePath = join(root, m.source);
  const actual = sha256Of(sourcePath);
  if (actual !== m.sha256) {
    throw new Error(`El original cambió: sha256 ${actual} ≠ manifiesto ${m.sha256}`);
  }
  const sheet = await readSheet(sourcePath);
  if (sheet.w !== m.size[0] || sheet.h !== m.size[1]) {
    throw new Error(`Tamaño de hoja ${sheet.w}×${sheet.h} ≠ manifiesto ${m.size.join('×')}`);
  }
  const out = extractAll(sheet, m);

  const atlasDir = join(root, 'public', 'assets', 'atlases');
  const reportDir = join(root, 'reports', 'sprites');
  mkdirSync(atlasDir, { recursive: true });
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(join(atlasDir, `${m.id}.png`), await encodePng(out.atlas));
  writeFileSync(join(atlasDir, `${m.id}.json`), out.atlasJson);
  writeFileSync(join(reportDir, 'preview_green.png'), await previewOn(out.atlas, { r: 88, g: 150, b: 60 }));
  writeFileSync(join(reportDir, 'preview_white.png'), await previewOn(out.atlas, { r: 255, g: 255, b: 255 }));
  writeFileSync(
    join(reportDir, 'qa.json'),
    JSON.stringify(
      out.frames.map((f) => ({ frame: f.frame, ...f.qa })),
      null,
      1,
    ) + '\n',
  );
  return out;
}
