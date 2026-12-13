/**
 * Extrae los 31 sprites de la hoja base y genera el atlas.
 *   npm run sprites:extract
 * Falla (exit 1) si el original cambió o si el control de calidad detecta pérdidas.
 */
import { runExtraction } from './sheetPipeline';

export const MAX_ANTENNA_LOSS = 0.1;

async function main(): Promise<number> {
  const out = await runExtraction(process.cwd());
  let failures = 0;
  for (const f of out.frames) {
    const bad = f.qa.pureBackgroundPixels > 0 || (f.isAnt && f.qa.antennaLoss >= MAX_ANTENNA_LOSS);
    if (bad) {
      failures++;
      console.error(
        `✗ ${f.frame}: fondo puro=${f.qa.pureBackgroundPixels}, pérdida de antenas=${(f.qa.antennaLoss * 100).toFixed(1)} %`,
      );
    }
  }
  console.log(`${out.frames.length} sprites → public/assets/atlases (${out.atlas.w}×${out.atlas.h}); previews en reports/sprites`);
  if (failures > 0) {
    console.error(`${failures} sprite(s) no pasan el control de calidad`);
    return 1;
  }
  console.log('✓ Control de calidad correcto');
  return 0;
}

process.exit(await main());
