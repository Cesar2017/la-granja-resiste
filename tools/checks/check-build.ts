/**
 * Comprueba el tamaño de la build (`dist/`): menos de 15 MB en total (DEVELOPMENT_PLAN, Fase 13).
 *   npm run build && npm run check:build
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const LIMIT_MB = 15;
const DIST = join(process.cwd(), 'dist');
if (!existsSync(DIST)) {
  console.error('No existe dist/: ejecuta antes `npm run build`.');
  process.exit(1);
}
const files: Array<{ path: string; size: number }> = [];
const walk = (dir: string): void => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else files.push({ path: relative(DIST, full).replace(/\\/g, '/'), size: statSync(full).size });
  }
};
walk(DIST);
const total = files.reduce((n, f) => n + f.size, 0);
console.log(`dist/: ${files.length} archivos, ${(total / 1e6).toFixed(2)} MB (límite ${LIMIT_MB} MB)`);
for (const f of [...files].sort((a, b) => b.size - a.size).slice(0, 5)) console.log(`  ${(f.size / 1e6).toFixed(2)} MB  ${f.path}`);
if (total > LIMIT_MB * 1e6) {
  console.error(`La build pesa más de ${LIMIT_MB} MB.`);
  process.exit(1);
}
