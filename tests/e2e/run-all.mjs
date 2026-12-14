/**
 * Ejecuta todas las pruebas de humo (`test:smoke*` de package.json) una tras otra y resume el resultado.
 * Necesita el servidor de desarrollo en http://localhost:5173 (`npm run dev`), salvo `carga-smoke` que usa `dist/` (`npm run build`).
 *   node tests/e2e/run-all.mjs [filtro]
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
const filter = process.argv[2] ?? '';
const list = Object.entries(scripts).filter(([name, cmd]) => name.startsWith('test:smoke') && String(cmd).includes('.mjs') && name !== 'test:smoke:all' && name.includes(filter));
const summary = [];
for (const [name, cmd] of list) {
  const file = String(cmd).replace(/^node\s+/, '');
  const run = spawnSync(process.execPath, [file], { encoding: 'utf8' });
  const last = (run.stdout.match(/(\d+)\/(\d+) comprobaciones[^\n]*/g) ?? []).at(-1) ?? '(sin resumen)';
  summary.push({ name, ok: run.status === 0, last });
  console.log(`${run.status === 0 ? 'OK  ' : 'FAIL'} ${name.padEnd(14)} ${last}`);
  if (run.status !== 0) console.log(run.stdout.split('\n').filter((l) => l.startsWith('FAIL')).join('\n') + run.stderr.split('\n').slice(0, 5).join('\n'));
}
const failed = summary.filter((s) => !s.ok);
console.log(`\n${summary.length - failed.length}/${summary.length} pruebas de humo superadas`);
process.exit(failed.length === 0 ? 0 : 1);
