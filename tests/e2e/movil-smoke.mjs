/**
 * Prueba de humo en móvil emulado (Fase 13, tarea 2): un Pixel 7 con Chromium y un iPhone 14 con WebKit, los dos en horizontal y
 * con toques reales (`touchscreen.tap`). Comprueba que el lienzo cabe, que se entra a la partida tocando, que los botones táctiles
 * miden ≥ 48 px *reales* de pantalla y que se puede colocar un objeto con dos toques.
 *   npm run dev   (en otra terminal)
 *   npm run test:smoke22
 * Es emulación (tamaño de pantalla, toques, agente de usuario): no sustituye a probar en un teléfono.
 */
import * as pw from 'playwright-core';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const errors = [];

const DEVICES = [
  { label: 'Pixel 7 (Chromium)', engine: 'chromium', device: 'Pixel 7 landscape', shot: 'movil-pixel7.png' },
  { label: 'iPhone 14 (WebKit)', engine: 'webkit', device: 'iPhone 14 landscape', shot: 'movil-iphone14.png' },
];

for (const d of DEVICES) {
  const browser = await pw[d.engine].launch({ headless: true, ...(d.engine === 'chromium' ? { channel: process.env.PW_CHANNEL ?? 'msedge' } : {}) });
  const ctx = await browser.newContext({ ...pw.devices[d.device] });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${d.label}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${d.label}: ${m.text()}`); });
  await page.goto(`${BASE_URL}/?test=1&seed=7&grains=1000`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__LGR_LOADED__ !== undefined, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const rect = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, vw: window.innerWidth, vh: window.innerHeight }; });
  const scale = rect.w / 1280;
  const toPage = (gx, gy) => ({ x: rect.x + gx * scale, y: rect.y + gy * scale });
  const tap = async (gx, gy) => { const p = toPage(gx, gy); await page.touchscreen.tap(p.x, p.y); };
  check(`${d.label}: el lienzo cabe en la pantalla (${rect.vw}×${rect.vh}) y mantiene 16:9`, rect.x >= -1 && rect.y >= -1 && rect.x + rect.w <= rect.vw + 1 && rect.y + rect.h <= rect.vh + 1 && Math.abs(rect.w / rect.h - 16 / 9) < 0.02, `canvas ${rect.w.toFixed(0)}×${rect.h.toFixed(0)}, escala ${scale.toFixed(2)}`);

  await tap(640, 400); // Jugar
  await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const T = (path, ...args) => page.evaluate(([p, a]) => { const parts = p.split('.'); let o = window.__LGR_TEST__; for (const k of parts.slice(0, -1)) o = o[k]; const v = o[parts.at(-1)]; return typeof v === 'function' ? v(...a) : v; }, [path, args]);
  check(`${d.label}: tocar «Jugar» entra a la partida`, true);

  // Los botones táctiles salen al tocar la pantalla; se comprueba su tamaño real.
  await page.waitForTimeout(500);
  const ui = await T('touchUi');
  const visible = ui.filter((u) => u.visible);
  check(`${d.label}: aparecen los botones de zoom`, visible.length >= 2, JSON.stringify(visible.map((u) => u.id)));
  const minReal = Math.min(...visible.map((u) => Math.min(u.w, u.h) * scale));
  check(`${d.label}: los botones miden ≥ 48 px reales`, visible.length > 0 && minReal >= 47.5, `${minReal.toFixed(1)} px`);

  const zin = visible.find((u) => u.id === 'zoom_in');
  const z0 = await T('camera.zoom');
  if (zin) await tap(zin.x + zin.w / 2, zin.y + zin.h / 2);
  await page.waitForTimeout(500);
  check(`${d.label}: tocar + acerca la cámara`, (await T('camera.zoom')) > z0);
  const zout = visible.find((u) => u.id === 'zoom_out');
  if (zout) await tap(zout.x + zout.w / 2, zout.y + zout.h / 2);
  await page.waitForTimeout(500);

  // Colocar con dos toques: carta 2 (fardo) y casilla (2, 3).
  const slot = await T('placement.slotCenter', 2);
  await tap(slot.x, slot.y);
  await page.waitForTimeout(300);
  check(`${d.label}: tocar una carta la elige`, (await T('placement.placing')) !== null);
  const cell = await T('cellToScreen', 2, 3);
  await tap(cell.x, cell.y);
  await page.waitForTimeout(500);
  check(`${d.label}: tocar una casilla coloca el objeto`, (await T('placement.occupant', 2, 3)) !== null, `casilla=${await T('placement.occupant', 2, 3)}`);
  await page.screenshot({ path: `reports/phase13/${d.shot}` });
  await ctx.close();
  await browser.close();
}

check('sin errores de consola ni de página', errors.length === 0, errors.slice(0, 3).join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
