import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { expect } from 'vitest';

/**
 * Los atlas publicados en `public/assets/atlases` son WebP (los optimiza `tools/assets/optimize-atlases.ts` después del extractor,
 * que escribe PNG). Aquí se comprueba que siguen al día con la salida del extractor: mismos fotogramas y misma imagen, salvo el
 * error de compresión del WebP.
 */
export async function expectPublishedAtlas(jsonPath: string, webpPath: string, extractorJson: string, atlas: { w: number; h: number; data: Uint8Array }): Promise<void> {
  const published = JSON.parse(readFileSync(jsonPath, 'utf8')) as { meta: { image: string } };
  const expected = JSON.parse(extractorJson) as { meta: { image: string } };
  expect(published.meta.image.replace(/\.webp$/, '.png')).toBe(expected.meta.image);
  published.meta.image = expected.meta.image;
  expect(published).toEqual(expected);
  const { data, info } = await sharp(webpPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height, info.channels]).toEqual([atlas.w, atlas.h, 4]);
  let rgb = 0;
  let alpha = 0;
  let solid = 0;
  for (let i = 0; i < data.length; i += 4) {
    alpha += Math.abs((data[i + 3] ?? 0) - (atlas.data[i + 3] ?? 0));
    if ((atlas.data[i + 3] ?? 0) > 16) {
      rgb += (Math.abs((data[i] ?? 0) - (atlas.data[i] ?? 0)) + Math.abs((data[i + 1] ?? 0) - (atlas.data[i + 1] ?? 0)) + Math.abs((data[i + 2] ?? 0) - (atlas.data[i + 2] ?? 0))) / 3;
      solid++;
    }
  }
  expect(rgb / Math.max(1, solid)).toBeLessThan(10);
  expect(alpha / (data.length / 4)).toBeLessThan(3);
}
