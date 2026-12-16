/**
 * Prueba de humo del táctil y la accesibilidad (Fase 11, tarea 5): pinza de dos dedos, botones táctiles (≥ 48 px, zurdos),
 * tamaño de texto y filtro de daltonismo desde Ajustes.
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke18
 */
/* eslint-disable no-undef */
import * as pw from 'playwright-core';
import { launchBrowser, touchSession } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const browser = await launchBrowser(pw);
const errors = [];

async function open(query, settings, hasTouch = true) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  if (settings) await page.addInitScript((s) => { if (!localStorage.getItem('lgr:settings')) localStorage.setItem('lgr:settings', s); }, JSON.stringify(settings));
  await page.goto(`${BASE_URL}/?test=1&seed=7${query}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  const T = (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]);
  const play = async () => { await page.mouse.click(640, 400); await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 6000 }); await page.waitForTimeout(600); };
  return { page, ctx, T, play };
}

const touchSeq = async (page, steps) => {
  const cdp = await touchSession(page.context(), page);
  for (const pts of steps) {
    await cdp.send('Input.dispatchTouchEvent', { type: pts.type, touchPoints: pts.points.map((p, id) => ({ x: p[0], y: p[1], id })) });
    await page.waitForTimeout(40);
  }
};

{
  // Botones táctiles (diestros) y pinza.
  const b = await open('&touch=1');
  await b.play();
  const ui = await b.T('touchUi');
  check('con ?touch=1 aparecen los botones de zoom', ui.filter((u) => u.visible).map((u) => u.id).sort().join() === 'zoom_in,zoom_out');
  check('el botón de cancelar solo aparece al elegir un objeto', ui.find((u) => u.id === 'cancel')?.visible === false);
  check('todos los botones miden al menos 48 px', ui.every((u) => u.w >= 48 && u.h >= 48), JSON.stringify(ui.map((u) => u.w)));
  check('diestros: los botones están en el borde derecho', ui.every((u) => u.x > 640));
  await b.page.screenshot({ path: 'reports/phase11/tactil-botones.png' });
  const zin = ui.find((u) => u.id === 'zoom_in');
  const z0 = await b.T('camera.zoom');
  await b.page.mouse.click(zin.x + zin.w / 2, zin.y + zin.h / 2);
  await b.page.waitForTimeout(400);
  const z1 = await b.T('camera.zoom');
  check('el botón + acerca la cámara', z1 > z0, `${z0} → ${z1}`);
  const zout = ui.find((u) => u.id === 'zoom_out');
  await b.page.mouse.click(zout.x + zout.w / 2, zout.y + zout.h / 2);
  await b.page.waitForTimeout(400);
  check('el botón − la aleja', (await b.T('camera.zoom')) < z1);
  await b.page.keyboard.press('Digit1');
  await b.page.waitForTimeout(200);
  const ui2 = await b.T('touchUi');
  check('con un objeto elegido sale el botón ✕, y al pulsarlo se suelta', ui2.find((u) => u.id === 'cancel')?.visible === true);
  const c = ui2.find((u) => u.id === 'cancel');
  await b.page.mouse.click(c.x + c.w / 2, c.y + c.h / 2);
  await b.page.waitForTimeout(200);
  check('✕ suelta el objeto', (await b.T('placement.placing')) === null);

  // Pinza: separar los dos dedos acerca la vista y no cuenta como toque en el tablero.
  const zBefore = await b.T('camera.zoom');
  const steps = [{ type: 'touchStart', points: [[560, 360], [720, 360]] }];
  for (let i = 1; i <= 6; i++) steps.push({ type: 'touchMove', points: [[560 - i * 25, 360], [720 + i * 25, 360]] });
  steps.push({ type: 'touchEnd', points: [] });
  await touchSeq(b.page, steps);
  await b.page.waitForTimeout(500);
  const zAfter = await b.T('camera.zoom');
  check('separar dos dedos acerca la vista (pinza)', zAfter > zBefore * 1.3, `${zBefore} → ${zAfter}`);
  check('la pinza no selecciona casillas', (await b.T('placement.inspected')) === null);
  const close = [{ type: 'touchStart', points: [[360, 360], [920, 360]] }];
  for (let i = 1; i <= 6; i++) close.push({ type: 'touchMove', points: [[360 + i * 40, 360], [920 - i * 40, 360]] });
  close.push({ type: 'touchEnd', points: [] });
  await touchSeq(b.page, close);
  await b.page.waitForTimeout(400);
  check('juntar los dedos aleja la vista', (await b.T('camera.zoom')) < zAfter);
  await b.ctx.close();
}

{
  // Zurdos: botones al borde izquierdo.
  const b = await open('&touch=1', { version: 1, accessibility: { leftHanded: true } });
  await b.play();
  const ui = await b.T('touchUi');
  check('zurdos: los botones están en el borde izquierdo', ui.length === 3 && ui.every((u) => u.x < 640), JSON.stringify(ui.map((u) => u.x)));
  await b.page.screenshot({ path: 'reports/phase11/tactil-zurdo.png' });
  await b.ctx.close();
}

{
  // Sin pantalla táctil ni ?touch=1, los botones no se ven.
  const b = await open('', undefined, false);
  await b.play();
  const ui = await b.T('touchUi');
  check('con ratón no se muestran los botones táctiles', ui.every((u) => !u.visible));
  await b.ctx.close();
}

{
  // Ajustes: tamaño del texto, daltonismo y modo zurdo se guardan.
  const b = await open('&select=1');
  await b.page.mouse.click(640, 490); // Ajustes
  await b.page.waitForTimeout(500);
  await b.page.screenshot({ path: 'reports/phase11/ajustes-accesibilidad.png' });
  await b.page.mouse.click(1000, 342); // zurdo
  await b.page.mouse.click(1000, 500); // daltonismo → protanopía
  await b.page.waitForTimeout(400);
  await b.page.mouse.click(1000, 430); // tamaño → grande (reinicia la escena)
  await b.page.waitForTimeout(600);
  await b.page.mouse.click(1000, 430); // → muy grande
  await b.page.waitForTimeout(600);
  await b.page.screenshot({ path: 'reports/phase11/ajustes-texto-muy-grande.png' });
  const saved = await b.page.evaluate(() => JSON.parse(localStorage.getItem('lgr:settings') ?? '{}').accessibility);
  check('el tamaño de texto «muy grande» queda guardado', saved?.textScale === 'muy_grande', JSON.stringify(saved));
  check('el daltonismo y el modo zurdo quedan guardados', saved?.colorblind === 'protanopia' && saved?.leftHanded === true);
  const webgl = await b.page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  await b.page.mouse.click(900, 680); // Volver
  await b.page.waitForTimeout(500);
  await b.page.screenshot({ path: 'reports/phase11/menu-texto-muy-grande.png' });
  await b.page.mouse.click(640, 400); // Jugar → niveles
  await b.page.waitForTimeout(500);
  await b.page.mouse.click(168, 525);
  await b.page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 6000 });
  await b.page.waitForTimeout(600);
  const cams = await b.T('a11y.colorblindCameras');
  check(webgl ? 'el filtro de daltonismo se aplica a las cámaras de la partida' : 'sin WebGL el filtro se ignora sin error', webgl ? cams > 0 : cams === 0, `cámaras=${cams}`);
  await b.page.screenshot({ path: 'reports/phase11/daltonismo-protanopia.png' });
  await b.ctx.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
