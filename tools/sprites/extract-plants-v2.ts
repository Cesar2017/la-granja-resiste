/**
 * Extrae las hojas de plantas v2 (assets-src/originals/plantas/**) y genera un atlas por planta.
 *   npm run sprites:extract-plants-v2 [-- <id de atlas>]
 */
import { runPlantsV2 } from './plantSheetV2';

const reports = await runPlantsV2(process.cwd(), process.argv[2]);
let total = 0;
for (const r of reports) {
  total += r.width * r.height;
  console.log(`${r.id}: ${r.frames} fotogramas (${r.width}×${r.height})${r.crossing.length > 0 ? ` · ${r.crossing.length} dibujos invaden la celda vecina` : ''}`);
  for (const c of r.crossing) console.log(`   aviso: ${c}`);
}
console.log(`Total: ${(total / 1e6).toFixed(1)} Mpx (${((total * 4) / 1048576).toFixed(0)} MB en GPU)`);
