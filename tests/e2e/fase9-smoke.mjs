/**
 * Prueba de humo de navegador: selección de 7 plantas antes del nivel y las plantas nuevas (muros con desgaste,
 * cactus, tomate bomba, proyectiles con sprite).
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke9    (SHOTS=1 guarda capturas en reports/phase8)
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
import { mkdirSync } from 'node:fs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await launchBrowser(pw);
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
const shot = async (name) => { if (process.env.SHOTS !== '1') return; mkdirSync('reports/phase8', { recursive: true }); await page.screenshot({ path: `reports/phase8/${name}.png` }); };

await page.goto(`${BASE_URL}/?test=1&pick=1&seed=7&grains=99999`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 400); // Jugar → pantalla de selección
await page.waitForFunction(() => window.__LGR_LOADOUT__ !== undefined, null, { timeout: 5000 });
await page.waitForTimeout(300);
const L = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_LOADOUT__[f](...a), [fn, args]);
check('la selección parte vacía y permite 7', (await L('chosen')).length === 0 && (await L('max')) === 7);
const ids = ['planta_guisante', 'muro_calabaza', 'planta_cactus', 'planta_tomate_bomba', 'planta_carnivora', 'planta_trigo', 'muro_yuca'];
for (const id of ids) {
  const c = await L('cardCenter', id);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(60);
}
check('con clics se eligen 7 plantas en orden', JSON.stringify(await L('chosen')) === JSON.stringify(ids));
const eighth = await L('cardCenter', 'planta_chile');
await page.mouse.click(eighth.x, eighth.y);
await page.waitForTimeout(100);
check('la octava no entra (máximo 7)', (await L('chosen')).length === 7 && !(await L('chosen')).includes('planta_chile'));
await shot('seleccion');
await page.mouse.click(1090, 690); // ¡A plantar!
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
await page.waitForTimeout(500);
const T = (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]);
check('la barra del juego lleva exactamente esas 7', (await T('placement.slotCenter', 7)) !== null && (await T('placement.slotCenter', 8)) === null);
await page.keyboard.press('Digit1');
await page.waitForTimeout(100);
check('la tecla 1 es la primera elegida', (await T('placement.placing')) === ids[0]);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

const click = async (r, c) => { const p = await T('cellToScreen', r, c); await page.mouse.click(p.x, p.y); await page.waitForTimeout(150); };
const put = async (slot, r, c) => { await page.keyboard.press(`Digit${slot}`); await page.waitForTimeout(100); await click(r, c); };
await put(2, 0, 3); // calabaza muro
await put(3, 2, 3); // cactus
await put(4, 3, 3); // tomate bomba
await put(7, 4, 3); // yuca
const occ = [await T('placement.occupant', 0, 3), await T('placement.occupant', 2, 3), await T('placement.occupant', 3, 3), await T('placement.occupant', 4, 3)];
check('se colocan calabaza, cactus, tomate y yuca', JSON.stringify(occ) === JSON.stringify(['muro_calabaza', 'planta_cactus', 'planta_tomate_bomba', 'muro_yuca']), JSON.stringify(occ));

// Hormigas en los carriles 0, 1, 2 y 3 y avance rápido hasta el contacto.
for (const lane of [0, 2, 3, 4]) {
  await T('sim.authorTrail', lane, 0);
  await T('sim.spawn', lane, 1);
}
await T('level.fastForward', 31, true);
await page.waitForTimeout(300);
await shot('plantas_contacto');
const defs = await T('defenses');
const by = (id) => defs.find((d) => d.defId === id);
check('la calabaza muro se desgasta pero resiste', by('muro_calabaza') && by('muro_calabaza').hp < by('muro_calabaza').maxHp && by('muro_calabaza').hp > 0, JSON.stringify(by('muro_calabaza')));
check('el cactus sigue en pie tras disparar', !!by('planta_cactus'));
await T('level.fastForward', 12, true);
await page.waitForTimeout(1600);
await shot('plantas_despues');
check('el tomate bomba explotó y desapareció', (await T('placement.occupant', 3, 3)) === null);
check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
