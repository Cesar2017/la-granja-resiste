import Phaser from 'phaser';
import type { GameCore } from '../../engine/core/GameCore';
import type { ContentRegistry } from '../../engine/data/ContentRegistry';
import { createInputSystem, mergeMappings, type InputSystem } from '../../engine/input';
import { CONTENT } from '../../game/content/loadContent';
import { INPUT_SERVICE, SETTINGS_SERVICE, UI_BLOCKER_SERVICE } from '../AppContext';
import { GamepadAdapter, type PadSource } from './GamepadAdapter';
import { t } from '../i18n';
import { showToast } from '../ui/Toast';
import { KeyboardAdapter } from './KeyboardAdapter';
import { PointerAdapter } from './PointerAdapter';

/** Evento del juego con la pinza de dos dedos (`{scale, dx, dy}`); lo escucha GameScene. */
export const PINCH_EVENT = 'input/pinch';

/** Mandos del navegador (si no hay Gamepad API, una lista vacía). */
function padSource(): PadSource {
  return { getGamepads: () => (typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()) : []) };
}

/**
 * Crea el sistema de entrada con los datos validados y lo engancha al juego:
 * adaptadores de teclado y puntero, una llamada a `pump` por frame y cancelación al perder el foco.
 * Se instala una sola vez (en Preload, cuando el contenido ya está validado).
 */
export function installInput(game: Phaser.Game, core: GameCore, content: ContentRegistry): InputSystem {
  const input = createInputSystem(content.get(CONTENT.inputActions), content.get(CONTENT.inputContexts), mergeMappings(content.get(CONTENT.inputMapping), content.get(CONTENT.inputPadMapping)));
  // Las reasignaciones guardadas se aplican al arrancar (no en pruebas de navegador: deben ser reproducibles).
  if (!new URLSearchParams(window.location.search).has('test')) {
    try {
      input.profile.load(core.services.get(SETTINGS_SERVICE).current.input.bindingsDelta);
      input.applyProfile(performance.now());
    } catch {
      // sin ajustes: controles por defecto
    }
  }
  core.services.register(INPUT_SERVICE, input);
  const blocker = core.services.get(UI_BLOCKER_SERVICE);

  input.manager.attach(new KeyboardAdapter(window, input.boundControls));
  input.manager.attach(
    new GamepadAdapter(padSource(), (s) => showToast(t(s === 'connected' ? 'pad.connected' : s === 'disconnected' ? 'pad.disconnected' : 'pad.unsupported'), s === 'unsupported' ? 6000 : 3000)),
  );
  input.manager.attach(
    new PointerAdapter(game.canvas, {
      toGame: (pageX, pageY) => ({ x: game.scale.transformX(pageX), y: game.scale.transformY(pageY) }),
      isUiAt: (x, y) => blocker.blocks(x, y),
      onPinch: (p) => game.events.emit(PINCH_EVENT, p),
    }),
  );

  // Las acciones se reparten al final de cada paso de Phaser, cuando las escenas ya se actualizaron.
  game.events.on(Phaser.Core.Events.POST_STEP, () => input.manager.pump(performance.now()));

  // Regla 6: sin foco no queda nada pulsado.
  const cancel = (): void => input.manager.cancelAll(performance.now());
  window.addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancel();
  });
  return input;
}
