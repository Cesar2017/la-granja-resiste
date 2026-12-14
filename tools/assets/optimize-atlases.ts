/**
 * Convierte los atlas PNG de `public/assets/atlases` a WebP (con transparencia) y actualiza los JSON y el manifiesto.
 *   npx tsx tools/assets/optimize-atlases.ts
 * Es repetible: lo que ya es WebP no se toca. Hay que ejecutarlo después de `sprites:extract*` (que escriben PNG).
 * No toca `assets-src/originals/**`.
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const PUBLIC = join(process.cwd(), 'public');
const MANIFEST = join(process.cwd(), 'src', 'data', 'assets-manifest.json');
const QUALITY = { quality: 90, alphaQuality: 95, effort: 6 } as const;

const stripBom = (s: string): string => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

interface Entry { key: string; type: string; url: string; atlasJson?: string }
const manifest = JSON.parse(stripBom(readFileSync(MANIFEST, 'utf8'))) as { groups: Record<string, Entry[]> };

let before = 0;
let after = 0;
for (const entries of Object.values(manifest.groups)) {
  for (const e of entries) {
    if (!e.url.endsWith('.png')) continue;
    const png = join(PUBLIC, e.url);
    if (!existsSync(png)) continue;
    const webpUrl = e.url.replace(/\.png$/, '.webp');
    const out = await sharp(png).webp(QUALITY).toBuffer();
    before += readFileSync(png).length;
    after += out.length;
    writeFileSync(join(PUBLIC, webpUrl), out);
    if (e.atlasJson) {
      const jsonPath = join(PUBLIC, e.atlasJson);
      const json = JSON.parse(stripBom(readFileSync(jsonPath, 'utf8'))) as { meta?: { image?: string } };
      if (json.meta) json.meta.image = json.meta.image?.replace(/\.png$/, '.webp');
      writeFileSync(jsonPath, JSON.stringify(json, null, 1) + '\n', 'utf8');
    }
    unlinkSync(png);
    e.url = webpUrl;
    console.log(`${e.key}: ${(readFileSync(join(PUBLIC, webpUrl)).length / 1e3).toFixed(0)} KB`);
  }
}
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`PNG → WebP: ${(before / 1e6).toFixed(2)} MB → ${(after / 1e6).toFixed(2)} MB`);
