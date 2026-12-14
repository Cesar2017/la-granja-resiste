/**
 * Prueba de humo del mando (Fase 11, tarea 4) con un `navigator.getGamepads` simulado: navegar menús y jugar el nivel 1.
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke17
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const browser = await launchBrowser(pw);
const errors = [];
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Back: 8, Start: 9, L3: 10, R3: 11, DpadUp: 12, DpadDown: 13, DpadLeft: 14, DpadRight: 15 };

async function open(query, mapping = 'standard') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.addInitScript((mapping) => {
    window.__PAD__ = { pressed: [], axes: [0, 0, 0, 0] };
    // eslint-disable-next-line no-undef
    navigator.getGamepads = () => [{
      index: 0, connected: true, mapping, axes: window.__PAD__.axes,
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: window.__PAD__.pressed.includes(i), value: window.__PAD__.pressed.includes(i) ? 1 : 0 })),
    }];
  }, mapping);
  await page.goto(`${BASE_URL}/?test=1&seed=7${query}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  const tap = async (name) => {
    await page.evaluate((i) => { window.__PAD__.pressed = [i]; }, BTN[name]);
    await page.waitForTimeout(120);
    await page.evaluate(() => { window.__PAD__.pressed = []; });
    await page.waitForTimeout(120);
  };
  const axes = async (a) => { await page.evaluate((v) => { window.__PAD__.axes = v; }, a); await page.waitForTimeout(450); await page.evaluate(() => { window.__PAD__.axes = [0, 0, 0, 0]; }); await page.waitForTimeout(150); };
  const T = (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]);
  return { page, tap, T, axes };
}

{
  // Menú → selección de nivel → partida, solo con el mando.
  const b = await open('&select=1');
  await b.tap('A'); // «Jugar» (primer botón enfocado)
  await b.page.screenshot({ path: 'reports/phase11/mando-niveles.png' });
  const inGame0 = await b.page.evaluate(() => window.__LGR_TEST__ !== undefined);
  check('A en «Jugar» abre la pantalla de niveles', inGame0 === false);
  await b.tap('A'); // nivel 1 (enfocado)
  await b.page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await b.page.waitForTimeout(500);
  check('A en el nivel 1 empieza la partida', (await b.T('level.id')) === 'huerto_manana');
  await b.page.close();
}

{
  const b = await open('&level=1');
  await b.tap('A'); // menú → partida directa (test)
  await b.page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await b.page.waitForTimeout(500);
  await b.tap('RB');
  check('RB elige el primer objeto de la barra', (await b.T('placement.placing')) === 'molino_viento', String(await b.T('placement.placing')));
  await b.tap('DpadDown'); // aparece el cursor en el centro
  await b.tap('DpadLeft');
  await b.tap('A');
  await b.page.waitForTimeout(300);
  check('A coloca el molino en la casilla del cursor', (await b.T('placement.occupant', 2, 3)) === 'molino_viento', String(await b.T('placement.occupant', 2, 3)));
  await b.page.screenshot({ path: 'reports/phase11/mando-partida.png' });
  await b.tap('Start');
  check('Start pausa la partida', (await b.T('isPaused')) === true);
  await b.tap('B'); // en la pausa, B reanuda
  await b.page.waitForTimeout(300);
  check('B reanuda', (await b.T('isPaused')) === false);
  await b.page.close();
}

{
  // Zoom con el stick derecho y reasignar un botón del mando.
  const b = await open('&level=1');
  await b.tap('A');
  await b.page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await b.page.waitForTimeout(400);
  const z0 = await b.T('camera.zoom');
  await b.axes([0, 0, 0, -1]); // stick derecho arriba
  const z1 = await b.T('camera.zoom');
  check('stick derecho arriba acerca la cámara', z1 > z0, `${z0} → ${z1}`);
  await b.axes([0, 0, 0, 1]);
  await b.axes([0, 0, 0, 1]);
  check('stick derecho abajo la aleja', (await b.T('camera.zoom')) < z1);
  await b.page.close();
}

{
  const b = await open('&level=1');
  await b.page.mouse.click(640, 490); // Ajustes
  await b.page.waitForTimeout(400);
  await b.page.mouse.click(640, 565); // Controles
  await b.page.waitForTimeout(400);
  await b.page.mouse.click(360, 50); // pestaña Mando
  await b.page.waitForTimeout(300);
  await b.page.screenshot({ path: 'reports/phase11/mando-controles.png' });
  await b.page.mouse.click(510, 150); // «Aceptar / colocar» (A)
  await b.page.waitForTimeout(200);
  await b.tap('L3'); // nuevo botón: L3 (libre)
  await b.page.waitForTimeout(300);
  await b.page.mouse.click(900, 665); // Volver a ajustes
  await b.page.waitForTimeout(300);
  await b.page.mouse.click(900, 680); // Volver al menú
  await b.page.waitForTimeout(400);
  await b.tap('A');
  await b.page.waitForTimeout(500);
  check('tras reasignar, A ya no acepta', (await b.page.evaluate(() => window.__LGR_TEST__ === undefined)) === true);
  await b.tap('L3');
  await b.page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 }).then(() => check('L3 acepta tras reasignar (empieza la partida)', true), () => check('L3 acepta tras reasignar (empieza la partida)', false));
  await b.page.close();
}

{
  const b = await open('', '');
  await b.page.waitForTimeout(500);
  const toast = await b.page.evaluate(() => document.querySelector('[role=status]')?.textContent ?? '');
  check('un mando sin mapeo estándar avisa', toast.includes('estándar'), toast);
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
