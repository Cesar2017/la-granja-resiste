/**
 * Prueba de humo de navegador de la Fase 5: combate visible (picotazo de la gallina, mordiscos al fardo, barras de
 * vida, migas, proyectiles) sin errores de consola.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke5    (SHOTS=1 guarda capturas en reports/phase5)
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
import { mkdirSync } from 'node:fs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await launchBrowser(pw);
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });

const P = (fn, ...args) => page.evaluate(([f, a]) => { const v = window.__LGR_TEST__.placement[f]; return typeof v === 'function' ? v(...a) : v; }, [fn, args]);
const sim = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__.sim[f](...a), [fn, args]);
const cell = (r, c) => page.evaluate(([a, b]) => window.__LGR_TEST__.cellToScreen(a, b), [r, c]);
const shot = async (name) => {
  if (process.env.SHOTS !== '1') return;
  mkdirSync('reports/phase5', { recursive: true });
  await page.screenshot({ path: `reports/phase5/${name}.png` });
};
const wait = (ms = 150) => page.waitForTimeout(ms);
const placeCard = async (slot, r, c) => {
  const s = await P('slotCenter', slot);
  await page.mouse.click(s.x, s.y);
  await wait();
  const p = await cell(r, c);
  await page.mouse.click(p.x, p.y);
  await wait();
};

await page.goto(`${BASE_URL}/?test=1&seed=7&grains=99999`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 400);
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
await wait(500);

// Proyectiles (con la simulación real y la vista): parábola y línea recta.
await sim('fire', 'calabaza', 3, 1.5, 6);
await sim('fire', 'semilla', 4, 1.5);
await wait(500);
check('los proyectiles disparados existen en la simulación', (await sim('projectiles')) >= 1, `activos=${await sim('projectiles')}`);
await shot('proyectiles');
await page.waitForFunction(() => window.__LGR_TEST__.sim.projectiles() === 0, null, { timeout: 8000 });
check('los proyectiles terminan y se liberan', (await sim('projectiles')) === 0);

// Gallina en (0,3) y fardo en (2,4); una obrera por carril.
await placeCard(3, 0, 3);
await placeCard(2, 2, 4);
check('gallina y fardo colocados', (await P('occupant', 0, 3)) === 'gallina' && (await P('occupant', 2, 4)) === 'fardo_paja');
await sim('spawn', 0, 1);
await sim('spawn', 2, 1);

await page.waitForFunction(() => window.__LGR_TEST__.sim.crumbs() > 0, null, { timeout: 30000 });
check('la gallina derrota a la obrera y suelta una miga visible', (await sim('crumbs')) >= 1);
await shot('miga');
await page.waitForTimeout(3000);
await shot('fardo_mordido'); // barra de vida del fardo
await page.waitForFunction(() => window.__LGR_TEST__.sim.crumbs() === 0, null, { timeout: 12000 });
check('la miga caduca y su vista se retira', (await sim('crumbs')) === 0);

// La otra obrera muerde el fardo: tarda; solo comprobamos que sigue habiendo defensa o que cayó sin errores.
await page.waitForTimeout(2000);
check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
