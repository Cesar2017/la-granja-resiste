/**
 * Prueba de humo del tutorial (Fase 11, tarea 2): sale en el nivel 1 con `?tutorial=1`, avanza al colocar objetos y se puede saltar.
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke15
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const browser = await launchBrowser(pw);
const errors = [];

async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${BASE_URL}/?test=1&seed=7${query}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  await page.mouse.click(640, 400);
  await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await page.waitForTimeout(600);
  return {
    page,
    T: (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]),
    wait: (ms = 150) => page.waitForTimeout(ms),
  };
}

{
  const b = await open('&level=1&tutorial=1');
  const s1 = await b.T('level.tutorial');
  check('el tutorial empieza en el paso 1 (molino)', s1?.n === 1 && s1.text === 'tutorial.molino', JSON.stringify(s1));
  await b.page.screenshot({ path: 'reports/phase11/tutorial.png' });
  const slot = await b.T('placement.slotCenter', 1);
  await b.page.mouse.click(slot.x, slot.y);
  await b.wait(150);
  const c = await b.T('cellToScreen', 2, 1);
  await b.page.mouse.click(c.x, c.y);
  await b.wait(500);
  const s2 = await b.T('level.tutorial');
  check('colocar el molino pasa al paso 2', s2?.n === 2, JSON.stringify(s2));
  await b.page.mouse.click(1080, 668); // «Saltar tutorial»
  await b.wait(400);
  check('«Saltar tutorial» lo termina', (await b.T('level.tutorial')) === null);
  await b.page.close();
}

{
  const b = await open('&level=1');
  check('sin `?tutorial=1` las pruebas no muestran la guía', (await b.T('level.tutorial')) === null);
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
