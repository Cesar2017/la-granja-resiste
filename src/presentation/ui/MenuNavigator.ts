import type Phaser from 'phaser';
import { CONTEXTS } from '../../game/input/farm-actions';
import { getInput } from '../AppContext';

/** Algo a lo que se puede llegar con el mando o el teclado en un menú: se resalta (`focus`) y se acciona (`activate`). */
export interface Focusable {
  activate(): void;
  focus(on: boolean): void;
}

export interface MenuNavOptions {
  /** Elementos por fila si el menú es una cuadrícula: arriba/abajo saltan una fila, izquierda/derecha uno. Sin él, es una lista. */
  readonly columns?: number;
  /** Qué hacer con CANCEL (B del mando, Esc). Sin él, no se atiende. */
  readonly onCancel?: () => void;
  /** Elemento enfocado al empezar (0 por defecto). */
  readonly initial?: number;
  /** Mientras devuelva true, la navegación no hace caso (p. ej. se está capturando una tecla nueva). */
  readonly isPaused?: () => boolean;
}

/** Siguiente posición al pulsar una dirección (pura: se prueba sin Phaser). Se queda en el borde, sin dar la vuelta. */
export function stepFocus(index: number, count: number, dir: 'up' | 'down' | 'left' | 'right', columns?: number): number {
  if (count <= 0) return 0;
  const delta = columns && columns > 1 ? { up: -columns, down: columns, left: -1, right: 1 }[dir] : { up: -1, down: 1, left: -1, right: 1 }[dir];
  const next = index + delta;
  // Una fila de más abajo que no existe lleva al último elemento (p. ej. el botón de «Comenzar»).
  if (next >= count) return dir === 'down' || dir === 'right' ? (index === count - 1 ? index : count - 1) : index;
  return next < 0 ? index : next;
}

/**
 * Navegación de menús con la cruceta, el stick o las flechas: mueve el foco, `CONFIRM` (A, Intro) acciona el elemento enfocado.
 * Escucha los contextos `MainMenu` y `Pause` (los menús y la pantalla de resultados usan uno u otro). Devuelve cómo desengancharlo.
 */
export function bindMenuNavigation(scene: Phaser.Scene, items: readonly Focusable[], opts: MenuNavOptions = {}): () => void {
  const dispatcher = getInput(scene).dispatcher;
  let index = Math.min(Math.max(opts.initial ?? 0, 0), Math.max(0, items.length - 1));
  const paint = (): void => items.forEach((it, i) => it.focus(i === index));
  paint();
  const started = (fn: () => void) => (e: { phase: string }): boolean | void => {
    if (e.phase !== 'started' || opts.isPaused?.()) return false;
    fn();
  };
  const offs: Array<() => void> = [];
  for (const ctx of [CONTEXTS.mainMenu, CONTEXTS.pause]) {
    for (const [action, dir] of [['GRID_UP', 'up'], ['GRID_DOWN', 'down'], ['GRID_LEFT', 'left'], ['GRID_RIGHT', 'right']] as const) {
      offs.push(
        dispatcher.on(ctx, action, started(() => {
          index = stepFocus(index, items.length, dir, opts.columns);
          paint();
        })),
      );
    }
    offs.push(dispatcher.on(ctx, 'CONFIRM', started(() => items[index]?.activate())));
    const cancel = opts.onCancel;
    if (cancel) offs.push(dispatcher.on(ctx, 'CANCEL', started(cancel)));
  }
  const off = (): void => offs.forEach((o) => o());
  scene.events.once('shutdown', off);
  return off;
}
