/**
 * Medida de la carga inicial (Fase 13): tiempo hasta poder mostrar el menú y bytes descargados, con la red limitada a «4G».
 * Sirve la carpeta `dist/` con un servidor propio que comprime con gzip el texto (.js, .json, .html), como lo haría GitHub Pages.
 *   npm run build
 *   npm run test:smoke21
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { createGzip } from 'node:zlib';
import { URL } from 'node:url';
import * as pw from 'playwright-core';
import { launchBrowser } from './launch.mjs';
if (process.env.SKIP_LOAD_SMOKE) {
  console.log('Omitida: la limitación de red usa el protocolo de Chromium.\n0/0 comprobaciones superadas');
  process.exit(0);
}
const BUDGET_SECONDS = Number(process.env.LOAD_BUDGET_S ?? 5);
const GAME_BUDGET_SECONDS = Number(process.env.GAME_LOAD_BUDGET_S ?? 10);
const DIST = join(process.cwd(), 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.css': 'text/css' };
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  let file = normalize(join(DIST, decodeURIComponent(url.pathname)));
  if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404).end(); return; }
  const ext = extname(file);
  const headers = { 'content-type': TYPES[ext] ?? 'application/octet-stream' };
  if (['.html', '.js', '.json', '.css', '.svg'].includes(ext)) {
    res.writeHead(200, { ...headers, 'content-encoding': 'gzip' });
    createReadStream(file).pipe(createGzip()).pipe(res);
  } else {
    res.writeHead(200, { ...headers, 'content-length': statSync(file).size });
    createReadStream(file).pipe(res);
  }
});
await new Promise((r) => server.listen(0, r));
const BASE_URL = `http://localhost:${server.address().port}`;

const browser = await launchBrowser(pw);
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let bytes = 0;
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
// «4G rápido» de las herramientas de Chrome: 9 Mbit/s de bajada, 1,5 Mbit/s de subida, 170 ms de latencia.
await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8, latency: 170 });
cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
const t0 = Date.now();
await page.goto(`${BASE_URL}/?test=1&seed=7`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.__LGR_LOADED__ !== undefined, null, { timeout: 120000, polling: 100 });
const seconds = (Date.now() - t0) / 1000;
console.log(`      menú listo en ${seconds.toFixed(1)} s con ${(bytes / 1e6).toFixed(1)} MB descargados (presupuesto ${BUDGET_SECONDS} s)`);
check(`la primera carga con 4G simulada tarda ≤ ${BUDGET_SECONDS} s`, seconds <= BUDGET_SECONDS, `${seconds.toFixed(1)} s`);
// Y al pulsar «Jugar»: se cargan las imágenes de la partida con la pantalla de carga.
const bytesMenu = bytes;
await page.waitForTimeout(800); // el menú aparece un instante después de la marca de «cargado»
const t1 = Date.now();
await page.mouse.click(640, 400);
await page.waitForFunction(() => window.__LGR_TEST__ !== undefined, null, { timeout: 60000, polling: 100 }).catch(async () => { await page.screenshot({ path: 'reports/phase13/carga-fallo.png' }); console.log('      la partida no arrancó; errores:', errors.slice(0, 3).join(' | ')); });
const gameSeconds = (Date.now() - t1) / 1000;
console.log(`      partida lista ${gameSeconds.toFixed(1)} s después de pulsar «Jugar» (${((bytes - bytesMenu) / 1e6).toFixed(1)} MB más)`);
check(`entrar a la partida con 4G simulada tarda ≤ ${GAME_BUDGET_SECONDS} s`, gameSeconds <= GAME_BUDGET_SECONDS, `${gameSeconds.toFixed(1)} s`);
check('sin errores de consola', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} comprobaciones superadas`);
process.exit(failed === 0 ? 0 : 1);
