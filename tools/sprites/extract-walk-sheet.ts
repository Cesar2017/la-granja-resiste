/**
 * Extrae los ciclos de caminata (8 hormigas × 6 fotogramas) de cada hoja y genera los atlas `ants_walk` y `ants_walk_fiero`.
 *   npm run sprites:extract-walk
 */
import { WALK_MANIFEST_PATHS, runWalkExtraction } from './walkSheet';

for (const manifest of WALK_MANIFEST_PATHS) {
  const out = await runWalkExtraction(process.cwd(), manifest);
  console.log(`${manifest}: ${out.frames.length} fotogramas (${out.atlas.w}×${out.atlas.h}, celda ${out.cell.w}×${out.cell.h})`);
}
