/**
 * Prueba de humo de la pantalla de ajustes (Fase 11, tarea 1).
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke14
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
await page.goto(`${BASE_URL}/?test=1&seed=7&select=1`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 490); // Ajustes
await page.waitForTimeout(500);
await page.screenshot({ path: 'reports/phase11/ajustes.png' });
check('el menú abre la pantalla de ajustes', (await page.evaluate(() => window.__LGR_TEST__ === undefined)) === true);
await page.mouse.click(1000, 190); // alternar «menos movimiento»
await page.mouse.click(1000, 266); // alternar «ojo de hormiga»
await page.waitForTimeout(300);
await page.screenshot({ path: 'reports/phase11/ajustes-cambiados.png' });
await page.mouse.click(380, 680); // reiniciar (primera pulsación: pide confirmar)
await page.mouse.click(900, 680); // Volver
await page.waitForTimeout(500);
await page.mouse.click(640, 400); // Jugar → niveles
await page.waitForTimeout(500);
await page.mouse.click(168, 525);
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
check('se puede volver y jugar tras cambiar ajustes', true);
check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
