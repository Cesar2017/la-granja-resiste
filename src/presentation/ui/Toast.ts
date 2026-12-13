/** Aviso breve sobre el juego (HTML, sin Phaser: sirve desde cualquier escena y desde la capa de entrada). No captura el ratón. */
export function showToast(text: string, ms = 3500): void {
  const el = document.createElement('div');
  el.textContent = text;
  el.setAttribute('role', 'status');
  Object.assign(el.style, {
    position: 'fixed',
    left: '50%',
    bottom: '24px',
    transform: 'translateX(-50%)',
    background: 'rgba(16, 48, 12, 0.92)',
    color: '#fff8dc',
    border: '2px solid #f2e6a0',
    borderRadius: '8px',
    padding: '8px 16px',
    font: '600 16px system-ui, sans-serif',
    pointerEvents: 'none',
    zIndex: '10',
  });
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
}
