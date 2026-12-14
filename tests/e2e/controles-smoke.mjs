/**
 * Prueba de humo de la reasignación de controles (Fase 11, tarea 3): cambiar la tecla de pausa en Ajustes → Controles y usarla en partida.
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke16
 */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const browser = await launchBrowser(pw);
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
const T = (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]);

await page.goto(`${BASE_URL}/?test=1&seed=7&level=1`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 490); // Ajustes
await page.waitForTimeout(400);
await page.mouse.click(640, 565); // Controles
await page.waitForTimeout(500);
await page.screenshot({ path: 'reports/phase11/controles.png' });
// Fila 1 (Pausa): botón de tecla en x=510, y=150.
await page.mouse.click(510, 150);
await page.waitForTimeout(200);
await page.keyboard.press('Tab'); // ya la usa «Plano / vista lateral»: se rechaza
await page.waitForTimeout(300);
await page.screenshot({ path: 'reports/phase11/controles-conflicto.png' });
await page.mouse.click(510, 150);
await page.waitForTimeout(200);
await page.keyboard.press('KeyK');
await page.waitForTimeout(300);
await page.screenshot({ path: 'reports/phase11/controles-cambiado.png' });
await page.mouse.click(900, 665); // Volver a ajustes
await page.waitForTimeout(400);
await page.mouse.click(900, 680);
await page.waitForTimeout(400);
await page.mouse.click(640, 400); // Jugar (test: directo al nivel)
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
await page.waitForTimeout(600);
await page.keyboard.press('KeyP');
await page.waitForTimeout(300);
check('la tecla P ya no pausa', (await T('isPaused')) === false);
await page.keyboard.press('KeyK');
await page.waitForTimeout(300);
check('la tecla K pausa la partida', (await T('isPaused')) === true);
check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
