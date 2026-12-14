/**
 * Prueba de humo de la pantalla de niveles (Fase 10, tarea 3): candados, elegir nivel, «¡Nuevo!» en resultados y «Siguiente nivel».
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke13
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await launchBrowser(pw);
const errors = [];

async function open() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${BASE_URL}/?test=1&seed=7&select=1`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  await page.mouse.click(640, 400); // Jugar → pantalla de niveles
  await page.waitForTimeout(600);
  return {
    page,
    T: (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]),
    wait: (ms = 150) => page.waitForTimeout(ms),
  };
}
const CARD = (i) => 168 + i * 236; // centro de la tarjeta i (0–4)

{
  const b = await open();
  check('«Jugar» abre la pantalla de niveles (aún no hay partida)', (await b.page.evaluate(() => window.__LGR_TEST__ === undefined)) === true);
  await b.page.screenshot({ path: 'reports/phase10/niveles.png' });
  await b.page.mouse.click(CARD(2), 525); // nivel 3: bloqueado, no hay botón
  await b.wait(800);
  check('un nivel bloqueado no se puede jugar', (await b.page.evaluate(() => window.__LGR_TEST__ === undefined)) === true);
  await b.page.mouse.click(CARD(0), 525);
  await b.page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await b.wait(500);
  check('el nivel 1 arranca desde su tarjeta', (await b.T('level.id')) === 'huerto_manana');
  await b.T('level.win');
  await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 7000 });
  await b.wait(1200);
  await b.page.screenshot({ path: 'reports/phase10/resultados-nueva-planta.png' });
  check('al ganar se desbloquea el nivel 2', (await b.T('progress.state')).unlocked.levels.includes('maizal_mediodia'));
  await b.page.mouse.click(640, 660); // Siguiente nivel
  await b.page.waitForFunction(() => window.__LGR_TEST__?.level?.id?.() === 'maizal_mediodia', null, { timeout: 7000 }).then(() => check('«Siguiente nivel» juega el nivel 2', true), () => check('«Siguiente nivel» juega el nivel 2', false));
  await b.page.close();
}

{
  const b = await open();
  await b.page.mouse.click(CARD(0), 525);
  await b.page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await b.T('level.win');
  await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 7000 });
  await b.wait(400);
  await b.page.mouse.click(480, 580); // Jugar de nuevo
  await b.page.waitForFunction(() => window.__LGR_TEST__?.level?.resultsOpen?.() === false, null, { timeout: 7000 });
  await b.wait(500);
  check('«Jugar de nuevo» repite el mismo nivel', (await b.T('level.id')) === 'huerto_manana');
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
