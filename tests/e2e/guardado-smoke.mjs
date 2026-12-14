/**
 * Prueba de humo del guardado robusto (Fase 12, tarea 1): ajustes dañados → copia de seguridad o valores de fábrica, con aviso.
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke19
 */
/* eslint-disable no-undef */
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const browser = await launchBrowser(pw);
const errors = [];

async function open(seed) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((items) => { for (const [k, v] of Object.entries(items)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, seed);
  await page.goto(`${BASE_URL}/?test=1&seed=7`, { waitUntil: 'load' });
  await page.waitForSelector('canvas');
  await page.waitForTimeout(2500);
  const toasts = await page.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent));
  const stored = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  return { page, ctx, toasts, stored };
}

{
  const a = await open({});
  check('sin guardado: ningún aviso', a.toasts.length === 0);
  await a.ctx.close();
}
{
  const b = await open({ 'lgr:settings': '{esto no es json', 'lgr:settings:bak': JSON.stringify({ version: 1, accessibility: { textScale: 'grande' } }) });
  check('ajustes dañados con copia buena: aviso de recuperación', b.toasts.some((t) => t?.includes('copia anterior')), JSON.stringify(b.toasts));
  check('se conserva el archivo dañado aparte', b.stored['lgr:settings:corrupt'] === '{esto no es json');
  await b.page.screenshot({ path: 'reports/phase12/guardado-recuperado.png' });
  await b.ctx.close();
}
{
  const c = await open({ 'lgr:settings': JSON.stringify({ version: 99 }) });
  check('ajustes de una versión futura: valores de fábrica, aviso y original conservado', c.toasts.some((t) => t?.includes('de fábrica')) && c.stored['lgr:settings:corrupt'] === JSON.stringify({ version: 99 }), JSON.stringify(c.toasts));
  await c.ctx.close();
}
check('sin errores de página', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
