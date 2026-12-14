/**
 * Prueba de humo de navegador de la progresión (Fase 10, tarea 1): ganar el nivel 1 guarda las estrellas y desbloquea las
 * plantas, el poder y el nivel siguiente; el modo libre y las derrotas no cuentan.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke12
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
  await page.waitForTimeout(500);
  return {
    page,
    T: (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]),
    wait: (ms = 150) => page.waitForTimeout(ms),
  };
}

{
  const b = await open('&level=1');
  const s0 = await b.T('progress.state');
  check('un perfil nuevo solo tiene el nivel 1 y 6 objetos', s0.unlocked.levels.length === 1 && s0.unlocked.defenses.length === 6 && Object.keys(s0.stars).length === 0, JSON.stringify(s0.unlocked.levels));
  await b.T('level.win');
  await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 7000 });
  await b.wait(400);
  const s1 = await b.T('progress.state');
  check('ganar el nivel 1 guarda sus estrellas', s1.stars.huerto_manana === 3, JSON.stringify(s1.stars));
  check('desbloquea el nivel 2', s1.unlocked.levels.includes('maizal_mediodia'));
  check('desbloquea guisante, cebada y calabaza', ['planta_guisante', 'planta_cebada', 'muro_calabaza'].every((d) => s1.unlocked.defenses.includes(d)) && s1.unlocked.defenses.length === 9);
  check('desbloquea el poder gallo', s1.unlocked.abilities.includes('gallo_amanecer'));
  const u = await b.T('progress.lastUnlock');
  check('la partida sabe qué desbloqueó ahora', u?.defenses.length === 3 && u?.levels[0] === 'maizal_mediodia');
  await b.page.close();
}

{
  const b = await open('');
  await b.T('level.win');
  await b.wait(1500);
  check('el modo libre no guarda avance', Object.keys((await b.T('progress.state')).stars).length === 0);
  await b.page.close();
}

{
  const b = await open('&level=1');
  await b.T('level.damageGranary', 100);
  await b.T('level.fastForward', 0.5);
  await b.page.waitForFunction(() => window.__LGR_TEST__.level.resultsOpen(), null, { timeout: 7000 });
  await b.wait(400);
  check('una derrota no desbloquea nada', Object.keys((await b.T('progress.state')).stars).length === 0);
  await b.page.close();
}

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
