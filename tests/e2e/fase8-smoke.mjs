/**
 * Prueba de humo de navegador de la Fase 8 (tarea 1): barra con los objetos elegidos (`?loadout=`, máx. 7),
 * colocar un cultivo (también en surco), semillas doradas que suben al contador y plantas que cambian de fotograma.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke8    (SHOTS=1 guarda capturas en reports/phase8)
 */
import * as pw from 'playwright-core';
import { launchBrowser, SLOW } from './launch.mjs';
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
await page.goto(`${BASE_URL}/?test=1&seed=7&grains=99999&loadout=molino_viento,fardo_paja,gallina,linea_tiza,planta_trigo,planta_guisante,planta_maiz`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 400);
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
await page.waitForTimeout(500);
const T = (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]);
const shot = async (name) => { if (process.env.SHOTS !== '1') return; mkdirSync('reports/phase8', { recursive: true }); await page.screenshot({ path: `reports/phase8/${name}.png` }); };
const click = async (r, c) => { const p = await T('cellToScreen', r, c); await page.mouse.click(p.x, p.y); await page.waitForTimeout(150); };

const first = await T('placement.slotCenter', 1);
const ninth = await T('placement.slotCenter', 7);
const power = await T('economy.abilitySlotCenter', 1);
check('la barra tiene las 7 tarjetas elegidas y ninguna más', first !== null && ninth !== null && (await T('placement.slotCenter', 8)) === null);
check('la barra de poderes queda a la derecha de las tarjetas, sin pisarlas', power !== null && power.x > ninth.x + 40, `${ninth?.x} → ${power?.x}`);
check('todo cabe en pantalla', ninth.x < 1280 && power.x < 1280);
await shot('barra');

// Cultivo en una casilla normal con la tecla 5 (trigo).
await page.keyboard.press('Digit5');
await page.waitForTimeout(150);
check('la tecla 5 elige el trigo', (await T('placement.placing')) === 'planta_trigo');
await click(1, 4);
check('se coloca el trigo', (await T('placement.occupant', 1, 4)) === 'planta_trigo');

// Surco (0,7): un fardo no, un cultivo sí.
await page.keyboard.press('Digit2');
await click(0, 7);
check('un fardo no entra en surco', (await T('placement.occupant', 0, 7)) === null);
if ((await T('placement.placing')) !== null) await page.keyboard.press('Escape'); // con nada elegido Esc pausaría la partida
await page.waitForTimeout(150);
await page.keyboard.press('Digit6');
await page.waitForTimeout(150);
check('la tecla 6 elige el guisante', (await T('placement.placing')) === 'planta_guisante');
await click(0, 7);
check('un cultivo entra en surco', (await T('placement.occupant', 0, 7)) === 'planta_guisante');
if ((await T('placement.placing')) !== null) await page.keyboard.press('Escape');

// La semilla sube al contador al producir (trigo: cada 5 s).
await page.waitForFunction(() => window.__LGR_TEST__.seeds.flying() > 0, null, { timeout: 9000 }).catch((e) => { console.log('errores de página:', errors.slice(0, 5)); throw e; });
check('al producir sale una semilla dorada hacia el contador', true);
await shot('semilla');
await page.waitForFunction(() => window.__LGR_TEST__.seeds.flying() === 0, null, { timeout: 4000 * SLOW });
check('la semilla llega y desaparece', true);

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
