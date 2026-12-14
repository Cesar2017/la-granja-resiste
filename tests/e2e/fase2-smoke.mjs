/**
 * Prueba de humo de navegador de la Fase 2: atlas cargados, desfile de hormigas, galería y rendimiento
 * (200 hormigas animadas). Requiere el servidor de desarrollo y Microsoft Edge.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke2    (BASE_URL=http://localhost:5173 por defecto)
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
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

const click = async (x, y) => { await page.mouse.click(x, y); await page.waitForTimeout(200); };
const hooks = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__[f](...a), [fn, args]);
const fps = (ms) => page.evaluate((span) => new Promise((resolve) => {
  let frames = 0; const t0 = performance.now();
  const tick = (t) => { frames++; if (t - t0 < span) requestAnimationFrame(tick); else resolve((frames * 1000) / (t - t0)); };
  requestAnimationFrame(tick);
}), ms);

// 1. Galería (menú → galería → todas las pestañas)
await page.goto(`${BASE_URL}/?test=1&parade=1`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await click(640, 570);
await page.waitForTimeout(500);
for (const [name, x] of [['objetos', 70], ['hormigas', 206], ['poderes', 342], ['escenario', 478], ['presets', 614], ['caminata', 750]]) {
  await click(x, 28);
  await page.waitForTimeout(250);
  check(`galería: pestaña ${name} sin errores`, errors.length === 0, errors[0] ?? '');
}
await click(1190, 28); // Volver
await page.waitForTimeout(400);

// 2. Tablero con desfile y atlas cargados
await click(640, 400);
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
await page.waitForTimeout(600);
check('atlas granja_base cargado', await hooks('hasTexture', 'granja_base'));
check('atlas ants_walk cargado', await hooks('hasTexture', 'ants_walk'));
check('atlas ants_walk_fiero cargado', await hooks('hasTexture', 'ants_walk_fiero'));
check('texturas generadas (sombra y punto)', (await hooks('hasTexture', 'fx/shadow')) && (await hooks('hasTexture', 'fx/dot')));
check('el desfile anima 9 hormigas (+ ninguna extra)', (await hooks('animatedViews')) === 9, `vistas=${await hooks('animatedViews')}`);

// 3. Rendimiento con 200 hormigas animadas
await page.waitForTimeout(500);
const base = await fps(1500);
const n = await hooks('stressAnts', 191); // 9 del desfile + 191 = 200
check('200 hormigas animadas', (await hooks('animatedViews')) === 200, `vistas=${await hooks('animatedViews')}`);
await page.waitForTimeout(500);
const loaded = await fps(3000);
check(`≥ ${MIN_FPS} FPS con 200 hormigas`, loaded >= MIN_FPS, `${loaded.toFixed(1)} FPS (base ${base.toFixed(1)}, n=${n})`);

check('sin errores de consola ni respuestas 4xx/5xx', errors.length === 0, errors.join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones correctas`);
process.exit(failed === 0 ? 0 : 1);
