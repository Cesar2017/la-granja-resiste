/**
 * Extrae las hojas de plantas (cultivos, ataque a distancia, ataque en el sitio y defensa) y genera sus atlas.
 *   npm run sprites:extract-plants
 */
import { PLANT_MANIFEST_PATHS, runPlantExtraction } from './plantSheet';

for (const path of PLANT_MANIFEST_PATHS) {
  const out = await runPlantExtraction(process.cwd(), path);
  console.log(`${path}: ${out.frameNames.length} fotogramas (${out.atlas.w}×${out.atlas.h})`);
}
