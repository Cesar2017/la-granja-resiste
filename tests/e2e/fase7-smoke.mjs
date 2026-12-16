/**
 * Prueba de humo de navegador de la Fase 7: el nivel se carga con granero y medidor, el aviso de avalancha,
 * derrota y victoria con su pantalla de resultados, y volver a jugar.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke7    (SHOTS=1 guarda capturas en reports/phase7)
 */
import * as pw from 'playwright-core';
import { launchBrowser, SLOW } from './launch.mjs';
import { mkdirSync } from 'node:fs';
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
  await page.waitForTimeout(500);
  return {
    page,
    L: (fn, ...args) => page.evaluate(([f, a]) => { const v = window.__LGR_TEST__.level[f]; return typeof v === 'function' ? v(...a) : v; }, [fn, args]),
    wait: (ms = 150) => page.waitForTimeout(ms),
    shot: async (name) => {
      if (process.env.SHOTS !== '1') return;
      mkdirSync('reports/phase7', { recursive: true });
      await page.screenshot({ path: `reports/phase7/${name}.png` });
    },
  };
}

// Modo libre (por defecto en pruebas): sin nivel.
{
  const b = await open('');
  check('sin ?level=1 las pruebas siguen en modo libre', (await b.L('active')) === false);
  await b.page.close();
}

// Plano del granjero (cámara cenital con mapa de calor).
{
  const b = await open('&grains=99999');
  const cam = () => b.page.evaluate(() => window.__LGR_TEST__.camera.mode());
  check('empieza en la vista lateral', (await cam()) === 'lateral');
  await b.page.evaluate(() => { window.__LGR_TEST__.sim.authorTrail(2, 1); window.__LGR_TEST__.sim.spawn(2, 2); });
  await b.wait(800);
  await b.page.keyboard.press('Tab');
  await b.wait(500);
  check('Tab abre el Plano del granjero', (await cam()) === 'planner');
  await b.shot('plano');
  // Con el plano abierto un clic en el tablero no coloca ni selecciona nada.
  await b.page.keyboard.press('Digit1');
  await b.wait(100);
  const c = await b.page.evaluate(() => window.__LGR_TEST__.cellToScreen(0, 3));
  await b.page.mouse.click(c.x, c.y);
  await b.wait(200);
  check('con el plano abierto no se coloca nada', (await b.page.evaluate(() => window.__LGR_TEST__.placement.defenseCount())) === 0);
  await b.page.keyboard.press('Tab');
  await b.wait(300);
  check('Tab vuelve a la vista lateral', (await cam()) === 'lateral');
  await b.page.mouse.click(1035, 35); // botón «Plano» del HUD
  await b.wait(400);
  check('el botón del HUD también abre el plano', (await cam()) === 'planner');
  await b.page.mouse.click(1035, 35);
  await b.wait(300);
  check('y lo cierra', (await cam()) === 'lateral');
  await b.page.close();
}

// Nivel 1.
{
  const b = await open('&level=1');
  check('con ?level=1 se carga el nivel', (await b.L('active')) === true);
  check('el granero empieza con 100', (await b.L('granary')).hp === 100);
  check('el guion empieza en calma', (await b.L('progress')).kind === 'calm' || (await b.L('progress')).index === 0);
  await b.shot('inicio');

  const secs = await b.L('fastForwardToWarning', 400);
  await b.wait(300);
  const w = await b.L('warning');
  const p = await b.L('progress');
  check('el aviso de avalancha llega a mitad del guion', w !== null && w.kind === 'mid', `tras ${secs.toFixed(0)} s: ${JSON.stringify(w)}`);
  check('la cuenta atrás es de 5 s o menos', p.warningLeft > 0 && p.warningLeft <= 5, String(p.warningLeft));
  await b.shot('aviso');
  await b.L('fastForward', 6, true);
  await b.wait(300);
  check('al acabar el aviso se apaga', (await b.L('warning')) === null);

  await b.L('damageGranary', 100);
  await b.L('fastForward', 0.5);
  const r = await b.L('result');
  check('con el granero a 0 se pierde', r?.outcome === 'lost' && r.stars === 0);
  await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 4000 * SLOW });
  check('aparece la pantalla de resultados', true);
  await b.wait(1500);
  await b.shot('derrota');
  await b.page.mouse.click(480, 580); // Jugar de nuevo
  await b.page.waitForFunction(() => window.__LGR_TEST__?.level.active() && window.__LGR_TEST__.level.result() === null, null, { timeout: 4000 * SLOW });
  await b.wait(400);
  check('Jugar de nuevo reinicia la partida', (await b.L('granary')).hp === 100 && (await b.L('resultsOpen')) === false);

  await b.L('win');
  await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 4000 * SLOW });
  await b.wait(1500);
  check('al ganar se muestra la victoria con 3 estrellas', (await b.L('result'))?.stars === 3);
  await b.shot('victoria');
  await b.page.mouse.click(800, 580); // Salir al menú
  await b.wait(600);
  check('Salir al menú cierra los resultados', (await b.L('resultsOpen')) === false);
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
