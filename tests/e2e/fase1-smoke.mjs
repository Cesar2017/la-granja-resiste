/**
 * Prueba de humo de navegador de la Fase 1 (menú → tablero → clic, HUD, pausa, F1) a 1280×720 y 1920×1080.
 * Requiere el servidor de desarrollo y Microsoft Edge instalado (o cambia 'channel').
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke     (BASE_URL=http://localhost:5173 por defecto)
 * Se sustituye por la suite Playwright completa en la Fase 11.
 */
import { tmpdir } from 'node:os';
import * as pw from 'playwright-core';
import { launchBrowser, touchSession } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = tmpdir();
const BASE_W = 1280, BASE_H = 720;
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await launchBrowser(pw);

for (const [vw, vh] of [[1280, 720], [1920, 1080]]) {
  console.log(`\n=== viewport ${vw}x${vh} ===`);
  const page = await browser.newPage({ viewport: { width: vw, height: vh } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${BASE_URL}/?test=1`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);

  const toPage = async (gx, gy) => {
    const r = await page.evaluate(() => { const b = document.querySelector('canvas').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
    return { x: r.l + (gx * r.w) / BASE_W, y: r.t + (gy * r.h) / BASE_H };
  };
  const clickGame = async (gx, gy) => { const p = await toPage(gx, gy); await page.mouse.click(p.x, p.y); await page.waitForTimeout(120); };
  const hooks = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__[f](...a), [fn, args]);

  await page.screenshot({ path: `${SHOTS}/menu_${vw}.png` });
  // A 1280 se empieza con clic en «Jugar»; a 1920, con Enter (CONFIRM del contexto MainMenu).
  if (vw === 1920) await page.keyboard.press('Enter');
  else await clickGame(640, 400);
  await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await page.waitForTimeout(400);
  check(`[${vw}] el menú lleva a la partida (${vw === 1920 ? 'Enter' : 'clic'})`, true);
  check(`[${vw}] contexto de entrada = [Gameplay]`, JSON.stringify(await hooks('contexts')) === '["Gameplay"]', JSON.stringify(await hooks('contexts')));

  // Clic en cada casilla → selecciona esa casilla
  let allOk = true;
  for (let row = 0; row < 5; row++) for (let col = 0; col < 9; col++) {
    const c = await hooks('cellToScreen', row, col);
    await clickGame(c.x, c.y);
    const sel = await hooks('selectedCell');
    if (!sel || sel.row !== row || sel.col !== col) { allOk = false; console.log('  mismatch', row, col, sel); }
  }
  check(`[${vw}] clic selecciona la casilla correcta (45/45)`, allOk);

  // Seleccionar una casilla y hacer clic sobre la barra del HUD → no cambia
  const c24 = await hooks('cellToScreen', 2, 4);
  await clickGame(c24.x, c24.y);
  await clickGame(300, 35); // barra del HUD
  const afterBar = await hooks('selectedCell');
  check(`[${vw}] clic en la barra del HUD no toca la selección`, afterBar && afterBar.row === 2 && afterBar.col === 4, JSON.stringify(afterBar));
  // Clic fuera del tablero y fuera del HUD → deselecciona
  await clickGame(640, 680);
  check(`[${vw}] clic fuera del tablero deselecciona`, (await hooks('selectedCell')) === null);

  // Pausa con Esc y P y con el botón del HUD
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  check(`[${vw}] Esc pausa`, (await hooks('isPaused')) === true);
  check(`[${vw}] en pausa el contexto Pause está apilado`, JSON.stringify(await hooks('contexts')) === '["Gameplay","Pause"]', JSON.stringify(await hooks('contexts')));
  await page.screenshot({ path: `${SHOTS}/pause_${vw}.png` });
  // Clic en una casilla durante la pausa no debe seleccionarla
  const c00 = await hooks('cellToScreen', 0, 0);
  await clickGame(c00.x, c00.y);
  check(`[${vw}] en pausa el clic no llega al tablero`, (await hooks('selectedCell')) === null);
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  check(`[${vw}] Esc reanuda`, (await hooks('isPaused')) === false);
  check(`[${vw}] al reanudar se retira Pause`, JSON.stringify(await hooks('contexts')) === '["Gameplay"]', JSON.stringify(await hooks('contexts')));
  await page.keyboard.press('p'); await page.waitForTimeout(250);
  check(`[${vw}] P pausa`, (await hooks('isPaused')) === true);
  await page.keyboard.press('p'); await page.waitForTimeout(250);
  check(`[${vw}] P reanuda`, (await hooks('isPaused')) === false);
  await clickGame(1170, 35); // botón Pausa del HUD
  check(`[${vw}] botón Pausa del HUD pausa`, (await hooks('isPaused')) === true);
  await clickGame(640, 360); // Reanudar
  check(`[${vw}] botón Reanudar reanuda`, (await hooks('isPaused')) === false);

  // F1
  check(`[${vw}] depuración oculta al inicio`, (await hooks('debugVisible')) === false);
  await page.keyboard.press('F1'); await page.waitForTimeout(250);
  check(`[${vw}] F1 muestra cuadrícula y coordenadas`, (await hooks('debugVisible')) === true);
  const c = await hooks('cellToScreen', 3, 6);
  const pp = await toPage(c.x, c.y); await page.mouse.move(pp.x, pp.y); await page.waitForTimeout(250);
  const hv = await hooks('hoveredCell');
  check(`[${vw}] hover sigue la casilla bajo el puntero tras pausar/reanudar`, hv && hv.row === 3 && hv.col === 6, JSON.stringify(hv));
  await page.screenshot({ path: `${SHOTS}/debug_${vw}.png` });
  await page.keyboard.press('F1'); await page.waitForTimeout(150);
  check(`[${vw}] F1 vuelve a ocultarla`, (await hooks('debugVisible')) === false);

  check(`[${vw}] sin errores en consola`, errors.length === 0, errors.join(' | '));
  await page.close();
}
// ---- Táctil (emulado): un tap es SELECT; un arrastre no lo es; el tap sobre el HUD no toca el tablero ----
{
  console.log('\n=== táctil 1280x720 ===');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${BASE_URL}/?test=1`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  const hooks = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__[f](...a), [fn, args]);
  const sleep = (ms) => page.waitForTimeout(ms);

  await page.touchscreen.tap(640, 400); // Jugar
  await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await sleep(400);

  const c = await hooks('cellToScreen', 1, 2);
  await page.touchscreen.tap(c.x, c.y);
  await sleep(200);
  let sel = await hooks('selectedCell');
  check('[touch] tap selecciona la casilla (Gesture:Tap → SELECT)', sel && sel.row === 1 && sel.col === 2, JSON.stringify(sel));

  await page.touchscreen.tap(300, 35); // barra del HUD
  await sleep(200);
  sel = await hooks('selectedCell');
  check('[touch] tap sobre la barra del HUD no toca la selección', sel && sel.row === 1 && sel.col === 2, JSON.stringify(sel));

  // Un arrastre (touchstart → touchmove > 8 px → touchend) no debe seleccionar la casilla donde termina.
  const d = await hooks('cellToScreen', 3, 5);
  const cdp = await touchSession(ctx, page);
  const pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(d.x, d.y) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(d.x + 40, d.y) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
  sel = await hooks('selectedCell');
  check('[touch] un arrastre no selecciona (el drag anula el tap)', sel && sel.row === 1 && sel.col === 2, JSON.stringify(sel));
  // Control positivo: el mismo gesto SIN movimiento (un tap por CDP) sí selecciona. Sin esto, la prueba anterior
  // pasaría también si los toques de CDP no llegaran a la página.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(d.x, d.y) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(250);
  sel = await hooks('selectedCell');
  check('[touch] control positivo: el mismo toque sin arrastre sí selecciona', sel && sel.row === 3 && sel.col === 5, JSON.stringify(sel));

  // Botón de pausa del HUD con el dedo
  await page.touchscreen.tap(1170, 35);
  await sleep(300);
  check('[touch] tap en el botón Pausa del HUD pausa', (await hooks('isPaused')) === true);
  await page.touchscreen.tap(640, 360); // Reanudar
  await sleep(300);
  check('[touch] tap en Reanudar reanuda', (await hooks('isPaused')) === false);
  check('[touch] sin errores en consola', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---- Pérdida de foco: una tecla mantenida se cancela y no queda pegada ----
{
  console.log('\n=== foco ===');
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE_URL}/?test=1`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await page.waitForTimeout(300);
  const hooks = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__[f](...a), [fn, args]);
  const sleep = (ms) => page.waitForTimeout(ms);

  // Caso real: se pulsa P, la ventana pierde el foco y la tecla se suelta fuera: el `keyup` nunca llega a la página.
  // Sin la cancelación por blur, el sistema creería que P sigue pulsada y la siguiente pulsación se ignoraría.
  const keydownP = () => page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true })));
  await keydownP(); await sleep(200);                        // P (sin keyup) → pausa
  check('[foco] P pausa', (await hooks('isPaused')) === true);
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); // pierde el foco; el keyup se perdió
  await sleep(100);
  await keydownP(); await sleep(250);                        // vuelve y pulsa P otra vez
  check('[foco] tras el blur la tecla no queda pegada: la nueva pulsación reanuda', (await hooks('isPaused')) === false);
  check('[foco] sin errores en consola', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones OK`);
process.exit(failed ? 1 : 0);
