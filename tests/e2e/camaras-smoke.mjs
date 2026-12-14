/**
 * Prueba de humo de navegador de las cámaras (Fase 9, tarea 1): ojo de hormiga en el aviso final, foto de la victoria,
 * zoom del jugador sin desajustar los clics y «reducir movimiento de cámara».
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke10   (SHOTS=1 guarda capturas en reports/phase9)
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
import { mkdirSync } from 'node:fs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await launchBrowser(pw);
const errors = [];

async function open(query, settings) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  if (settings) await page.addInitScript((s) => window.localStorage.setItem('lgr:settings', s), JSON.stringify(settings));
  await page.goto(`${BASE_URL}/?test=1&seed=7${query}`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  await page.mouse.click(640, 400);
  await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
  await page.waitForTimeout(500);
  return {
    page,
    T: (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]),
    wait: (ms = 150) => page.waitForTimeout(ms),
    shot: async (name) => {
      if (process.env.SHOTS !== '1') return;
      mkdirSync('reports/phase9', { recursive: true });
      await page.screenshot({ path: `reports/phase9/${name}.png` });
    },
  };
}

// Ojo de hormiga y victoria en el nivel 1.
{
  const b = await open('&level=1');
  await b.T('level.fastForwardToWarning', 400);
  await b.wait(200);
  check('el aviso de media avalancha NO dispara el ojo de hormiga', (await b.T('shots.lastShot')) === null);
  await b.T('level.fastForward', 6, true);
  await b.T('level.fastForwardToWarning', 600);
  await b.wait(300);
  const w = await b.T('level.warning');
  check('llega el aviso de la avalancha final', w?.kind === 'final', JSON.stringify(w));
  check('el aviso final dispara el ojo de hormiga', (await b.T('shots.lastShot')) === 'antEye');
  await b.wait(900);
  const zoomMid = await b.T('shots.zoom');
  await b.shot('ojo-de-hormiga');
  check('a mitad de la toma la cámara hace zoom', zoomMid > 1.1, String(zoomMid));
  // La entrada no se bloquea durante la toma: se puede elegir un objeto con el teclado.
  await b.page.keyboard.press('Digit1');
  await b.wait(100);
  check('la entrada sigue activa durante la toma', (await b.T('placement.placing')) !== null);
  await b.page.keyboard.press('Escape');
  await b.wait(1700);
  check('la toma dura ~2 s y la cámara vuelve a su sitio', (await b.T('shots.shot')) === null && Math.abs((await b.T('shots.zoom')) - 1) < 0.01, String(await b.T('shots.zoom')));

  await b.T('level.win');
  await b.wait(400);
  check('al ganar se pide la foto de la victoria', (await b.T('shots.lastShot')) === 'victory');
  await b.wait(1500);
  await b.shot('victoria');
  check('durante la foto los resultados aún no aparecen', (await b.T('level.resultsOpen')) === false);
  await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 5000 });
  check('los resultados aparecen al acabar la foto', true);
  await b.page.close();
}

// Zoom del jugador: los clics siguen cayendo en la casilla correcta.
{
  const b = await open('&grains=9999');
  await b.T('shots.zoomBy', 1.5);
  await b.wait(150);
  const z = await b.T('shots.zoom');
  check('el zoom del jugador se aplica y se limita a 1,6', Math.abs(z - 1.5) < 0.01);
  await b.T('shots.zoomBy', 3);
  check('el zoom no pasa de 1,6', Math.abs((await b.T('shots.zoom')) - 1.6) < 0.01);
  await b.T('shots.reset');
  await b.T('shots.zoomBy', 1.4);
  await b.wait(150);
  const z2 = await b.T('shots.zoom');
  const p = await b.T('cellToScreen', 2, 4); // coordenadas de mundo
  const sx = (p.x - 640) * z2 + 640;
  const sy = (p.y - 360) * z2 + 360;
  await b.shot('zoom');
  await b.page.keyboard.press('Digit1');
  await b.wait(100);
  await b.page.mouse.click(sx, sy);
  await b.wait(300);
  const occ = await b.T('placement.occupant', 2, 4);
  check('con zoom 1,4 el clic coloca en la casilla que se ve bajo el puntero', occ !== null, String(occ));
  await b.T('shots.reset');
  await b.page.close();
}

// Cámaras pequeñas: minimapa del nido y seguimiento de la Reina.
{
  const free = await open('');
  check('en modo libre no hay minimapa del nido', (await free.T('minis.nest')) === false);
  await free.page.close();
  const b = await open('&level=1&scenario=frente_nido');
  await b.wait(400);
  check('en un nivel se ve el minimapa del nido', (await b.T('minis.nest')) === true);
  check('sin Reina no hay cámara de seguimiento', (await b.T('minis.queen')) === false);
  await b.shot('minimapa');
  await b.T('minis.spawn', 'reina', 2);
  await b.wait(900);
  check('al salir la Reina aparece su cámara de seguimiento', (await b.T('minis.queen')) === true);
  await b.shot('camara-reina');
  await b.page.keyboard.press('Tab');
  await b.wait(400);
  check('con el plano abierto se ocultan las cámaras pequeñas', (await b.T('minis.nest')) === false && (await b.T('minis.queen')) === false);
  await b.page.keyboard.press('Tab');
  await b.wait(400);
  check('al cerrar el plano vuelven', (await b.T('minis.nest')) === true && (await b.T('minis.queen')) === true);
  await b.page.close();
}

// Reducir movimiento: ni ojo de hormiga ni foto.
{
  const b = await open('&level=1', { version: 1, accessibility: { reduceCameraMotion: true } });
  check('las tomas se rechazan con «reducir movimiento»', (await b.T('shots.request', 'antEye')) === false && (await b.T('shots.request', 'victory')) === false);
  await b.T('level.fastForwardToWarning', 400);
  await b.T('level.fastForward', 6, true);
  await b.T('level.fastForwardToWarning', 600);
  await b.wait(500);
  check('sin movimiento no hay zoom en la avalancha final', (await b.T('shots.lastShot')) === null && (await b.T('shots.zoom')) === 1);
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
