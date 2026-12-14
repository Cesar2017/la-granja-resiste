/**
 * Prueba de humo de navegador de escenarios y entorno (Fase 9, tarea 2): los 5 escenarios (`?scenario=`), lluvia con charcos
 * llenos, faroles de la noche y memoria estable tras reiniciar la partida varias veces.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke11   (SHOTS=1 guarda capturas en reports/phase9)
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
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
  await page.waitForTimeout(800);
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

const ids = ['huerto_manana', 'maizal_mediodia', 'tarde_lluvia', 'establo_noche', 'frente_nido'];
for (const id of ids) {
  const b = await open(`&scenario=${id}`);
  check(`?scenario=${id} carga ese escenario`, (await b.T('env.scenario')) === id);
  const raining = await b.T('env.raining');
  const lights = await b.T('env.lights');
  check(`${id}: lluvia ${id === 'tarde_lluvia' ? 'sí' : 'no'} y ${id === 'establo_noche' ? 3 : 0} faroles`, raining === (id === 'tarde_lluvia') && lights === (id === 'establo_noche' ? 3 : 0), `lluvia=${raining} faroles=${lights}`);
  await b.wait(500);
  await b.shot(`escenario-${id}`);
  await b.page.close();
}

// Lluvia del poder en un escenario seco: aparece y se retira.
{
  const b = await open('&scenario=huerto_manana&powers=all&ready=1');
  check('sin lluvia al empezar', (await b.T('env.raining')) === false && (await b.T('env.wet')) === false);
  await b.T('env.castRain');
  await b.wait(1800);
  check('el poder lluvia activa la marca wet y las gotas', (await b.T('env.wet')) === true && (await b.T('env.raining')) === true);
  await b.shot('lluvia-poder');
  await b.page.waitForTimeout(8500);
  await b.wait(1500);
  check('al acabar el poder se retira la lluvia', (await b.T('env.wet')) === false && (await b.T('env.raining')) === false);
  await b.page.close();
}

// Memoria: reiniciar 5 veces el nivel en el establo no acumula texturas.
{
  const b = await open('&level=1&scenario=establo_noche');
  const base = await b.T('env.textureCount');
  let stable = true;
  let last = base;
  for (let i = 0; i < 5; i++) {
    await b.T('level.win');
    await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 7000 });
    await b.wait(1200);
    await b.page.mouse.click(480, 580); // Jugar de nuevo
    await b.page.waitForFunction(() => window.__LGR_TEST__?.level.active() && window.__LGR_TEST__.level.result() === null, null, { timeout: 5000 });
    await b.wait(600);
    last = await b.T('env.textureCount');
    if (last !== base) stable = false;
  }
  check('tras 5 reinicios el número de texturas no crece', stable, `${base} → ${last}`);
  check('tras reiniciar sigue siendo el establo con 3 faroles', (await b.T('env.scenario')) === 'establo_noche' && (await b.T('env.lights')) === 3);
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
