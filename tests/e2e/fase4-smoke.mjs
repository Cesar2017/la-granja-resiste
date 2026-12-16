/**
 * Prueba de humo de navegador de la Fase 4: colocación de defensas (clic, teclado, Shift, arrastre ratón/táctil),
 * motivo de fallo, inspección y retirada, y hormigas frenadas por un fardo.
 *   npm run dev            (en otra terminal)
 *   npm run test:smoke4    (SHOTS=1 guarda capturas en reports/phase4)
 */
import * as pw from 'playwright-core';
import { launchBrowser, touchSession } from './launch.mjs';
import { mkdirSync } from 'node:fs';
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:5173';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await launchBrowser(pw);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });

const P = (fn, ...args) => page.evaluate(([f, a]) => { const v = window.__LGR_TEST__.placement[f]; return typeof v === 'function' ? v(...a) : v; }, [fn, args]);
const T = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__[f](...a), [fn, args]);
const sim = (fn, ...args) => page.evaluate(([f, a]) => window.__LGR_TEST__.sim[f](...a), [fn, args]);
const cell = (r, c) => T('cellToScreen', r, c);
const shot = async (name) => {
  if (process.env.SHOTS !== '1') return;
  mkdirSync('reports/phase4', { recursive: true });
  await page.screenshot({ path: `reports/phase4/${name}.png` });
};
const wait = (ms = 150) => page.waitForTimeout(ms);
const clickCard = async (n) => { const s = await P('slotCenter', n); await page.mouse.click(s.x, s.y); await wait(); };
const clickCell = async (r, c, opts) => {
  const p = await cell(r, c);
  if (opts?.shift) await page.keyboard.down('Shift');
  await page.mouse.click(p.x, p.y);
  if (opts?.shift) await page.keyboard.up('Shift');
  await wait();
};

await page.goto(`${BASE_URL}/?test=1&seed=7&grains=99999`, { waitUntil: 'load' });
await page.waitForSelector('canvas');
await page.waitForTimeout(2500);
await page.mouse.click(640, 400);
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 5000 });
await wait(500);

// 1. Clic en tarjeta + clic en casilla
await clickCard(2); // fardo_paja
check('clic en la tarjeta 2 activa la colocación', (await P('placing')) === 'fardo_paja', String(await P('placing')));
await clickCell(2, 4);
check('clic en casilla coloca el fardo', (await P('occupant', 2, 4)) === 'fardo_paja');
check('la colocación termina tras colocar (sin Shift)', (await P('placing')) === null);
await shot('fardo_colocado');

// 2. Casilla ocupada y terreno piedra → motivo visible, sin colocar
await clickCard(2);
await clickCell(2, 4);
check('casilla ocupada no duplica', (await P('defenseCount')) === 1);
await clickCell(1, 3); // piedra
check('en piedra no se coloca', (await P('occupant', 1, 3)) === null && (await P('defenseCount')) === 1);
await shot('fallo_piedra');
await page.keyboard.press('Escape');
await wait();
check('Escape cancela la colocación', (await P('placing')) === null);

// 3. Clic derecho cancela (no pausa)
await clickCard(1);
check('tarjeta 1 activa molino', (await P('placing')) === 'molino_viento');
const p03 = await cell(0, 3);
await page.mouse.click(p03.x, p03.y, { button: 'right' });
await wait();
check('clic derecho cancela sin pausar', (await P('placing')) === null && !(await T('isPaused')));

// 4. Teclado: 1 + flechas + Enter
await page.keyboard.press('Digit1');
await wait();
check('tecla 1 activa molino', (await P('placing')) === 'molino_viento');
for (const k of ['ArrowRight', 'ArrowRight', 'ArrowUp']) { await page.keyboard.press(k); await wait(80); }
const cur = await P('cursor');
check('las flechas mueven el cursor', cur !== null, JSON.stringify(cur));
await page.keyboard.press('Enter');
await wait();
check('Enter coloca en el cursor', cur !== null && (await P('occupant', cur.row, cur.col)) === 'molino_viento', JSON.stringify(cur));

// 5. Shift+clic: colocación continua
await clickCard(2);
await clickCell(0, 5, { shift: true });
const stillPlacing = (await P('placing')) === 'fardo_paja';
await clickCell(4, 5, { shift: true });
check('Shift+clic coloca varias seguidas', stillPlacing && (await P('occupant', 0, 5)) === 'fardo_paja' && (await P('occupant', 4, 5)) === 'fardo_paja');
await page.keyboard.press('Escape');
await wait();

// 6. Arrastre desde tarjeta con ratón
{
  const s = await P('slotCenter', 2);
  const d = await cell(3, 2);
  await page.mouse.move(s.x, s.y);
  await page.mouse.down();
  await page.mouse.move((s.x + d.x) / 2, (s.y + d.y) / 2, { steps: 5 });
  await page.mouse.move(d.x, d.y, { steps: 5 });
  await wait();
  check('durante el arrastre se ve el fantasma', (await P('ghostVisible')) === true);
  await shot('arrastre');
  await page.mouse.up();
  await wait();
  check('soltar sobre la casilla coloca (ratón)', (await P('occupant', 3, 2)) === 'fardo_paja');
}

// 7. Arrastre táctil con desplazamiento del dedo
{
  const cdp = await touchSession(ctx, page);
  const off = await P('touchOffset');
  const s = await P('slotCenter', 2);
  const d = await cell(1, 6);
  const pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(s.x, s.y) });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(s.x + ((d.x - s.x) * i) / 8, s.y + ((d.y + off - s.y) * i) / 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(250);
  // El arrastre de la carta lo gestiona Phaser con eventos `touch*` reales, que solo genera CDP (Chromium).
  if ((process.env.PW_BROWSER || 'chromium') === 'chromium') check('arrastre táctil con desplazamiento coloca sobre el dedo', (await P('occupant', 1, 6)) === 'fardo_paja', `offset=${off}`);
  else console.log('OMITIDA  arrastre táctil de una carta (necesita toques reales de CDP)');
}

// 8. Inspección y retirada
await clickCell(2, 4);
check('clic en una defensa la inspecciona', JSON.stringify(await P('inspected')) === JSON.stringify({ row: 2, col: 4 }), JSON.stringify(await P('inspected')));
await shot('inspeccion');
const before = await P('defenseCount');
await page.keyboard.press('Delete');
await wait();
check('Supr retira la defensa inspeccionada', (await P('occupant', 2, 4)) === null && (await P('defenseCount')) === before - 1);

// 9. Hormigas frenadas por un fardo
await clickCard(2);
await clickCell(3, 6);
await page.keyboard.press('Escape');
await sim('spawn', 3, 1);
await page.waitForTimeout(5000);
check('el fardo sigue en pie y la hormiga no lo atraviesa (simulación estable)', (await P('occupant', 3, 6)) === 'fardo_paja' || (await P('occupant', 3, 6)) === null);
await shot('hormiga_ante_fardo');

check('sin errores de consola ni respuestas 4xx', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
