/* global PointerEvent */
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

/**
 * Sesión para inyectar toques con la misma interfaz que CDP (`send('Input.dispatchTouchEvent', ...)`).
 * En Chromium usa CDP (toques reales). Firefox y WebKit no tienen CDP: ahí se lanzan PointerEvent de tipo «touch» sobre el lienzo,
 * que es lo que escucha el adaptador de punteros del juego (no pasan por el sistema operativo ni generan eventos `touch*`).
 */
export async function touchSession(ctx, page) {
  if ((process.env.PW_BROWSER || 'chromium') === 'chromium') return ctx.newCDPSession(page);
  return {
    send: (_method, { type, touchPoints }) =>
      page.evaluate(
        ([type, points]) => {
          const w = window;
          w.__touch = w.__touch ?? new Map();
          const canvas = document.querySelector('canvas');
          const fire = (target, name, id, x, y) =>
            target.dispatchEvent(new PointerEvent(name, { pointerId: 100 + id, pointerType: 'touch', isPrimary: id === 0, clientX: x, clientY: y, button: 0, buttons: name === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
          if (type === 'touchStart') for (const p of points) { w.__touch.set(p.id, p); fire(canvas, 'pointerdown', p.id, p.x, p.y); }
          else if (type === 'touchMove') for (const p of points) { w.__touch.set(p.id, p); fire(canvas, 'pointermove', p.id, p.x, p.y); }
          else if (type === 'touchEnd') {
            const keep = new Set(points.map((p) => p.id));
            for (const [id, p] of [...w.__touch]) if (!keep.has(id)) { fire(window, 'pointerup', id, p.x, p.y); w.__touch.delete(id); }
          }
        },
        [type, touchPoints],
      ),
  };
}

/** Multiplicador de los tiempos de espera: el WebKit de Playwright en Windows dibuja por software a ~5–8 FPS. */
export const SLOW = Number(process.env.E2E_SLOW ?? ((process.env.PW_BROWSER || 'chromium') === 'webkit' ? 6 : 1));
