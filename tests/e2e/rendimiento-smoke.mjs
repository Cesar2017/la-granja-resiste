/**
 * Prueba de humo del rendimiento (Fase 12, tarea 3): escenario de estrés en el navegador (45 defensas, 200 hormigas) y
 * medición del p95 del tiempo de frame, más el presupuesto adaptativo de efectos.
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke20
 * Ojo: el navegador sin cabeza dibuja por software (sin GPU), así que las cifras son más pesimistas que en un portátil.
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const browser = await launchBrowser(pw);
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
await page.goto(`${BASE_URL}/?test=1&seed=7&grains=1000000&perf=1`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 400);
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 6000 });
await page.waitForTimeout(800);
const T = (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]);

check('el Profiler está activo con ?perf=1', (await T('perf.profiled')) === true);
// Tablero lleno y 200 hormigas simuladas (más 200 vistas animadas sueltas, la prueba de estrés de la Fase 2).
const mix = ['molino_viento', 'fardo_paja', 'gallina', 'planta_guisante', 'catapulta_calabazas', 'planta_cactus'];
await page.evaluate(([mix]) => {
  const sim = window.__LGR_TEST__.sim;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) sim.place(c === 0 ? 'molino_viento' : mix[(r + c) % mix.length], r, c);
}, [mix]);
await page.waitForTimeout(600);
await T('sim.spawn', 0, 40);
await T('sim.spawn', 1, 40);
await T('sim.spawn', 2, 40);
await T('sim.spawn', 3, 40);
await T('sim.spawn', 4, 40);
await T('stressAnts', 100);
await page.waitForTimeout(500);
await T('perf.reset');
let sumAnts = 0;
for (let i = 0; i < 12; i++) {
  // Se reponen las hormigas que caen para mantener unas 200 durante la medición.
  const n = await T('sim.antCount');
  sumAnts += n;
  const missing = Math.max(0, 200 - n);
  for (let lane = 0; lane < 5; lane++) if (missing > 0) await T('sim.spawn', lane, Math.ceil(missing / 5));
  await page.waitForTimeout(500);
}
const p95 = await T('perf.p95');
const avg = await T('perf.avg');
const meanAnts = sumAnts / 12;
check('se mantuvieron del orden de 200 hormigas en juego (media ≥ 130)', meanAnts >= 130, `media=${meanAnts.toFixed(0)}`);
console.log(`      frame medio ${avg.toFixed(1)} ms · p95 ${p95.toFixed(1)} ms (objetivo en un portátil con GPU: ≤ 16,6 ms)`);
const P95_MAX = Number(process.env.P95_MAX_MS ?? 50);
check(`p95 del frame dentro de un margen razonable para dibujo por software (≤ ${P95_MAX} ms)`, p95 <= P95_MAX, `p95=${p95.toFixed(1)}`);
await page.screenshot({ path: 'reports/phase12/estres.png' });
const scale = await T('perf.fxScale');
check('el presupuesto de efectos está entre 10 % y 100 %', scale >= 0.1 && scale <= 1, `escala=${scale}`);
check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
