import type { ActionDispatcher } from '../../engine/input';
import type { CellCoord } from '../../engine/grid/Grid';
import { ABILITY_CONTEXT, slotOfAbilityControl, type AbilityController } from './AbilityController';
import { PLACEMENT_CONTEXTS, slotOfControl, type PlacementController } from './PlacementController';

/** Ids de los contextos definidos en `input-contexts.json`. */
export const CONTEXTS = { mainMenu: 'MainMenu', gameplay: 'Gameplay', pause: 'Pause', ability: ABILITY_CONTEXT, ...PLACEMENT_CONTEXTS } as const;

/** LB/RB del mando recorren la barra de objetos (−1 / +1); cualquier otro control, 0. */
function padStep(control: string): 1 | -1 | 0 {
  return control === 'Pad:RB' ? 1 : control === 'Pad:LB' ? -1 : 0;
}

/** Lo que la partida ofrece a la entrada. El núcleo no conoce la proyección: la casilla se la pide la presentación. */
export interface GameplayTarget {
  cellAt(x: number, y: number): CellCoord | null;
  selectCell(cell: CellCoord | null): void;
  pause(): void;
  /** Alterna la vista lateral y el Plano del granjero. */
  switchCamera?(): void;
  /** Acerca (`1`) o aleja (`-1`) la cámara con el teclado o el mando. */
  zoom?(direction: 1 | -1): void;
  /** Solo existe en builds de desarrollo. */
  toggleDebug?(): void;
}

type Unsub = () => void;

/** Acción de la granja → efecto. Cada acción reacciona al inicio de la pulsación (`started`). */
export function registerGameplayHandlers(d: ActionDispatcher, t: GameplayTarget): Unsub {
  const offs: Unsub[] = [
    d.on(CONTEXTS.gameplay, 'SELECT', (e) => {
      if (e.phase !== 'started' || !e.pointer) return false;
      t.selectCell(t.cellAt(e.pointer.x, e.pointer.y));
    }),
    d.on(CONTEXTS.gameplay, 'PAUSE', (e) => {
      if (e.phase !== 'started') return false;
      t.pause();
    }),
    // Sin nada que cancelar, Esc pausa (INPUT_SYSTEM §6). El clic derecho solo cancela: no pausa.
    d.on(CONTEXTS.gameplay, 'CANCEL', (e) => {
      if (e.phase !== 'started' || e.source.control === 'Mouse:Right') return false;
      t.pause();
    }),
  ];
  const switchCamera = t.switchCamera;
  if (switchCamera) {
    // La cámara se puede cambiar en cualquier momento: también colocando, inspeccionando o apuntando un poder.
    for (const ctx of [CONTEXTS.gameplay, CONTEXTS.ability, ...Object.values(PLACEMENT_CONTEXTS)]) {
      offs.push(
        d.on(ctx, 'CAMERA_SWITCH', (e) => {
          if (e.phase !== 'started') return false;
          switchCamera();
        }),
      );
    }
  }
  const toggle = t.toggleDebug;
  if (toggle) {
    offs.push(
      d.on(CONTEXTS.gameplay, 'DEBUG_TOGGLE', (e) => {
        if (e.phase !== 'started') return false;
        toggle();
      }),
    );
  }
  const zoom = t.zoom;
  if (zoom) {
    for (const ctx of [CONTEXTS.gameplay, CONTEXTS.ability, ...Object.values(PLACEMENT_CONTEXTS)]) {
      offs.push(
        d.on(ctx, 'CAMERA_ZOOM_IN', (e) => {
          if (e.phase !== 'started') return false;
          zoom(1);
        }),
        d.on(ctx, 'CAMERA_ZOOM_OUT', (e) => {
          if (e.phase !== 'started') return false;
          zoom(-1);
        }),
      );
    }
  }
  return () => offs.forEach((off) => off());
}

/**
 * Colocación e inspección de objetos (INPUT_SYSTEM §8): elegir con las teclas 1..8, mover el cursor de casillas,
 * colocar con clic, toque o Enter, seguir colocando con Mayús + clic, cancelar con Esc o clic derecho y retirar con Supr.
 * `selectCell` es la misma función que usa el clic normal sobre el tablero (resalta y abre la inspección).
 */
export function registerPlacementHandlers(
  d: ActionDispatcher,
  c: PlacementController,
  t: { cellAt(x: number, y: number): CellCoord | null; selectCell(cell: CellCoord | null): void },
): Unsub {
  const started = (fn: (e: Parameters<Parameters<ActionDispatcher['on']>[2]>[0]) => void) => (e: Parameters<Parameters<ActionDispatcher['on']>[2]>[0]): boolean | void => {
    if (e.phase !== 'started') return false;
    fn(e);
  };
  const offs: Unsub[] = [];
  for (const ctx of [CONTEXTS.gameplay, CONTEXTS.placement]) {
    offs.push(
      d.on(ctx, 'SELECT_OBJECT', started((e) => {
        const step = padStep(e.source.control);
        if (step !== 0) return c.stepSlot(step);
        const slot = slotOfControl(e.source.control);
        if (slot !== null) c.chooseSlot(slot);
      })),
      d.on(ctx, 'GRID_UP', started(() => c.moveCursor(-1, 0))),
      d.on(ctx, 'GRID_DOWN', started(() => c.moveCursor(1, 0))),
      d.on(ctx, 'GRID_LEFT', started(() => c.moveCursor(0, -1))),
      d.on(ctx, 'GRID_RIGHT', started(() => c.moveCursor(0, 1))),
    );
  }
  offs.push(
    // Sin objeto elegido, Enter selecciona (e inspecciona) la casilla del cursor.
    d.on(CONTEXTS.gameplay, 'CONFIRM', started(() => {
      const cell = c.current.cursor;
      if (cell) t.selectCell(cell);
    })),
    // SELECT y CONFIRM llegan aquí reinterpretados como PLACE_OBJECT.
    d.on(CONTEXTS.placement, 'PLACE_OBJECT', started((e) => {
      if (e.pointer) {
        const cell = t.cellAt(e.pointer.x, e.pointer.y);
        if (cell) c.place(cell);
      } else {
        c.placeAtCursor();
      }
    })),
    d.on(CONTEXTS.placement, 'PLACE_OBJECT_MULTI', started((e) => {
      const cell = e.pointer ? t.cellAt(e.pointer.x, e.pointer.y) : c.current.cursor;
      if (cell) c.place(cell, true);
    })),
    d.on(CONTEXTS.placement, 'CANCEL', started(() => void c.cancel())),
    d.on(CONTEXTS.inspection, 'CANCEL', started(() => void c.closeInspection())),
    d.on(CONTEXTS.inspection, 'REMOVE_OBJECT', started(() => void c.removeInspected())),
  );
  return () => offs.forEach((off) => off());
}

/**
 * Poderes (INPUT_SYSTEM §8): Q W E R T Y eligen el poder; si pide objetivo, el clic, el toque o Enter lo señalan
 * (carril, objeto, casilla) y Esc o el clic derecho lo cancelan. El cursor del teclado es el de la colocación.
 */
export function registerAbilityHandlers(
  d: ActionDispatcher,
  a: AbilityController,
  placement: PlacementController,
  t: { cellAt(x: number, y: number): CellCoord | null },
): Unsub {
  const started = (fn: (e: Parameters<Parameters<ActionDispatcher['on']>[2]>[0]) => void) => (e: Parameters<Parameters<ActionDispatcher['on']>[2]>[0]): boolean | void => {
    if (e.phase !== 'started') return false;
    fn(e);
  };
  const offs: Unsub[] = [];
  for (const ctx of [CONTEXTS.gameplay, CONTEXTS.placement, CONTEXTS.inspection, CONTEXTS.ability]) {
    offs.push(
      d.on(ctx, 'SELECT_ABILITY', started((e) => {
        const slot = slotOfAbilityControl(e.source.control);
        if (slot !== null) a.chooseSlot(slot);
      })),
    );
  }
  // Mientras se elige objetivo, las flechas mueven el cursor y los números siguen eligiendo objeto (suelta el poder).
  offs.push(
    d.on(CONTEXTS.ability, 'GRID_UP', started(() => placement.moveCursor(-1, 0))),
    d.on(CONTEXTS.ability, 'GRID_DOWN', started(() => placement.moveCursor(1, 0))),
    d.on(CONTEXTS.ability, 'GRID_LEFT', started(() => placement.moveCursor(0, -1))),
    d.on(CONTEXTS.ability, 'GRID_RIGHT', started(() => placement.moveCursor(0, 1))),
    d.on(CONTEXTS.ability, 'SELECT_OBJECT', started((e) => {
      const step = padStep(e.source.control);
      const slot = slotOfControl(e.source.control);
      if (step === 0 && slot === null) return;
      a.cancel();
      if (step !== 0) placement.stepSlot(step);
      else if (slot !== null) placement.chooseSlot(slot);
    })),
    // SELECT y CONFIRM llegan aquí reinterpretados como ABILITY_TARGET.
    d.on(CONTEXTS.ability, 'ABILITY_TARGET', started((e) => {
      const cell = e.pointer ? t.cellAt(e.pointer.x, e.pointer.y) : placement.current.cursor;
      if (cell) a.pick(cell);
    })),
    d.on(CONTEXTS.ability, 'CANCEL', started(() => void a.cancel())),
  );
  return () => offs.forEach((off) => off());
}

export function registerPauseHandlers(d: ActionDispatcher, t: { resume(): void }): Unsub {
  const resume = (e: { phase: string }): boolean | void => {
    if (e.phase !== 'started') return false;
    t.resume();
  };
  const offs = [d.on(CONTEXTS.pause, 'PAUSE', resume), d.on(CONTEXTS.pause, 'CANCEL', resume)];
  return () => offs.forEach((off) => off());
}

export function registerMenuHandlers(d: ActionDispatcher, t: { start(): void }): Unsub {
  return d.on(CONTEXTS.mainMenu, 'CONFIRM', (e) => {
    if (e.phase !== 'started') return false;
    t.start();
  });
}
