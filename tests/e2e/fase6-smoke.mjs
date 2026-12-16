/**
 * Prueba de humo de navegador de la Fase 6: granos, coste de colocación, tarjetas atenuadas, barra de poderes
 * (clic, teclado, selección de carril y de casilla) y recogida de migas con el puntero.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke6    (SHOTS=1 guarda capturas en reports/phase6)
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
  const api = {
    page,
    E: (fn, ...args) => page.evaluate(([f, a]) => { const v = window.__LGR_TEST__.economy[f]; return typeof v === 'function' ? v(...a) : v; }, [fn, args]),
    P: (fn, ...args) => page.evaluate(([f, a]) => { const v = window.__LGR_TEST__.placement[f]; return typeof v === 'function' ? v(...a) : v; }, [fn, args]),
    sim: (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__.sim[f](...a), [fn, args]),
    cell: (r, c) => page.evaluate(([a, b]) => window.__LGR_TEST__.cellToScreen(a, b), [r, c]),
    wait: (ms = 150) => page.waitForTimeout(ms),
    shot: async (name) => {
      if (process.env.SHOTS !== '1') return;
      mkdirSync('reports/phase6', { recursive: true });
      await page.screenshot({ path: `reports/phase6/${name}.png` });
    },
  };
  api.clickCell = async (r, c) => { const p = await api.cell(r, c); await page.mouse.click(p.x, p.y); await api.wait(); };
  api.clickCard = async (n) => { const s = await api.P('slotCenter', n); await page.mouse.click(s.x, s.y); await api.wait(); };
  api.clickPower = async (n) => { const s = await api.E('abilitySlotCenter', n); await page.mouse.click(s.x, s.y); await api.wait(); };
  api.power = async (id) => (await api.E('abilities')).find((a) => a.id === id);
  return api;
}

// ── Sesión A: saldo inicial real (100 granos) ────────────────────────────────────────────────────────────
{
  const a = await open('');
  check('la partida empieza con 100 granos', (await a.E('grains')) === 100, String(await a.E('grains')));
  check('con 100 granos todas las tarjetas están activas', (await a.E('affordable', 3)) === true && (await a.E('affordable', 1)) === true);
  await a.clickCard(1); // molino 50
  await a.clickCell(0, 0);
  check('colocar el molino cuesta 50', (await a.E('grains')) === 50, String(await a.E('grains')));
  await a.page.waitForTimeout(200);
  check('con 50 granos la gallina (100) queda atenuada y el fardo (25) no', (await a.E('affordable', 3)) === false && (await a.E('affordable', 2)) === true);
  await a.shot('sin_fondos');
  await a.clickCard(3);
  await a.clickCell(1, 1);
  check('sin granos suficientes no se coloca (no_funds)', (await a.P('occupant', 1, 1)) === null && (await a.E('grains')) === 50);
  await a.page.keyboard.press('Escape');
  await a.wait();
  check('solo se expone la lluvia por defecto', JSON.stringify(await a.E('slots')) === '["lluvia"]', JSON.stringify(await a.E('slots')));
  await a.clickPower(1);
  check('la lluvia en espera no se lanza', ((await a.power('lluvia'))?.active ?? 1) === 0);
  await a.page.close();
}

// ── Sesión B: poderes listos, todos expuestos y saldo holgado ─────────────────────────────────────────────
{
  const b = await open('&grains=1000&powers=all&ready=1');
  check('?powers=all expone los 6 poderes', (await b.E('slots')).length === 6);
  await b.shot('barra_poderes');

  await b.clickPower(1); // lluvia: sin objetivo
  const lluvia = await b.power('lluvia');
  check('clic en la lluvia la lanza (efecto activo y espera en marcha)', lluvia.active > 0 && lluvia.remaining > 50, JSON.stringify(lluvia));

  await b.sim('spawn', 1, 1);
  await b.page.keyboard.press('KeyE'); // perro pastor (3.ª ranura): pide carril
  await b.wait();
  check('la tecla E pide un carril', (await b.E('selecting'))?.stage === 'lane');
  await b.shot('elegir_carril');
  await b.clickCell(1, 5);
  check('clic en el tablero lanza el perro y termina la selección', (await b.E('selecting')) === null && ((await b.power('perro_pastor'))?.remaining ?? 0) > 80);

  await b.clickCard(2); // fardo
  await b.clickCell(2, 4);
  check('fardo colocado en (2,4)', (await b.P('occupant', 2, 4)) === 'fardo_paja');
  await b.clickPower(6); // mano de la abuela
  check('la mano pide primero el objeto', (await b.E('selecting'))?.stage === 'from');
  await b.clickCell(2, 4);
  check('luego pide la casilla de destino', (await b.E('selecting'))?.stage === 'to');
  await b.clickCell(0, 1);
  check('el objeto se mueve a la casilla elegida', (await b.P('occupant', 0, 1)) === 'fardo_paja' && (await b.P('occupant', 2, 4)) === null);
  await b.shot('mano_abuela');

  // Migas: gallina + una obrera; al pasar el puntero por la miga se recoge sola.
  await b.clickCard(3);
  await b.clickCell(3, 3);
  const grainsBefore = await b.E('grains');
  await b.sim('spawn', 3, 1);
  await b.page.waitForFunction(() => window.__LGR_TEST__.economy.crumbs() > 0, null, { timeout: 40000 });
  const at = await b.E('crumbPosition');
  await b.wait(400);
  await b.shot('miga_en_el_suelo');
  await b.page.mouse.move(at.x - 60, at.y);
  await b.page.mouse.move(at.x, at.y, { steps: 6 });
  await b.page.waitForFunction(() => window.__LGR_TEST__.economy.crumbs() === 0, null, { timeout: 4000 * SLOW });
  check('pasar el puntero por la miga la recoge (+5 granos)', (await b.E('grains')) === grainsBefore + 5, `${grainsBefore} → ${await b.E('grains')}`);
  await b.shot('miga_recogida');
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
