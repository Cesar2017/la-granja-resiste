/**
 * Abre el navegador de las pruebas de humo. Por defecto Microsoft Edge (como en el equipo de desarrollo).
 *   PW_BROWSER=chromium|firefox|webkit   motor de Playwright (por defecto chromium)
 *   PW_CHANNEL=chrome|msedge|...         canal de Chromium instalado en el sistema (por defecto msedge; vacío = el Chromium de Playwright)
 */
export function launchBrowser(pw) {
  const name = process.env.PW_BROWSER || 'chromium';
  const channel = name === 'chromium' ? (process.env.PW_CHANNEL ?? 'msedge') : '';
  return pw[name].launch({ headless: true, ...(channel ? { channel } : {}) });
}
