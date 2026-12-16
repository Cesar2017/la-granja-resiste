/**
 * Prueba de humo de navegador de la Fase 3: simulación + vistas en el tablero real (hormigas, rastro, panel de
 * depuración) y rendimiento con 200 obreras. Requiere el servidor de desarrollo y Microsoft Edge.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke3    (BASE_URL=http://localhost:5173 por defecto; SHOTS=1 guarda capturas en reports/phase3)
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
import { mkdirSync } from 'node:fs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const MIN_FPS = Number(process.env.MIN_FPS ?? 50);
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await launchBrowser(pw);
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });

const sim = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__.sim[f](...a), [fn, args]);
const fps = (ms) => page.evaluate((span) => new Promise((resolve) => {
  let frames = 0; const t0 = performance.now();
  const tick = (t) => { frames++; if (t - t0 < span) requestAnimationFrame(tick); else resolve((frames * 1000) / (t - t0)); };
  requestAnimationFrame(tick);
}), ms);
const shot = async (name) => {
  if (process.env.SHOTS !== '1') return;
  mkdirSync('reports/phase3', { recursive: true });
  await page.screenshot({ path: `reports/phase3/${name}.png` });
};

await page.goto(`${BASE_URL}/?test=1&seed=7`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 400); // Jugar
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
await page.waitForTimeout(500);

check('el tablero arranca sin hormigas ni rastros', (await sim('antCount')) === 0 && (await sim('fieldTotal')) === 0);
const t0 = await sim('tick');
await page.waitForTimeout(500);
const t1 = await sim('tick');
check('la simulación avanza a ~60 ticks/s', (MIN_FPS < 30 ? t1 - t0 >= 1 : t1 - t0 >= 20) && t1 - t0 <= 40, `ticks en 0,5 s = ${t1 - t0}`);

// Rastro + 10 obreras
await sim('authorTrail', 3, 2);
await sim('spawn', 3, 10);
await page.waitForTimeout(600);
check('10 obreras con vista', (await sim('antCount')) === 10, `vistas=${await sim('antCount')}`);
check('el rastro está en el campo', (await sim('fieldTotal')) > 0);
await page.waitForTimeout(6000);
await shot('obreras_y_rastro');

// Botones del panel de depuración (+1 obrera) no seleccionan casilla
const before = await sim('antCount');
await page.mouse.click(300, 660);
await page.waitForTimeout(300);
check('el botón «+1 obrera» del panel genera una hormiga', (await sim('antCount')) === before + 1, `${before} → ${await sim('antCount')}`);

// Rendimiento con 200 obreras
await sim('spawn', 0, 40); await sim('spawn', 1, 40); await sim('spawn', 2, 40); await sim('spawn', 3, 40); await sim('spawn', 4, 40);
await page.waitForTimeout(2500);
const n = await sim('antCount');
check('≈200 obreras con vista', n >= 200, `vistas=${n}`);
await shot('200_obreras');
const loaded = await fps(3000);
check(`≥ ${MIN_FPS} FPS con ${n} obreras`, loaded >= MIN_FPS, `${loaded.toFixed(1)} FPS`);

// Aspecto fiero (?walk=fiero) y procedural (?walk=procedural): arrancan sin errores y muestran hormigas
for (const style of ['fiero', 'procedural']) {
  await page.goto(`${BASE_URL}/?test=1&seed=7&walk=${style}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  await page.mouse.click(640, 400);
  await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await sim('authorTrail', 3, 2);
  await sim('spawn', 3, 3);
  await sim('spawn', 1, 2);
  await page.waitForTimeout(5000);
  check(`aspecto ${style}: 5 obreras con vista`, (await sim('antCount')) === 5);
  await shot(`aspecto_${style}`);
}

check('sin errores de consola ni respuestas 4xx/5xx', errors.length === 0, errors.join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones correctas`);
process.exit(failed === 0 ? 0 : 1);
