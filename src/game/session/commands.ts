import type { EntityId } from '../../engine/world';
import type { AbilityTarget } from '../abilities/effects';

/** Operaciones del panel de depuración (solo se aceptan en modo depuración; la presentación decide cuándo las envía). */
export type DebugOp =
  | { readonly op: 'spawnAnt'; readonly antId: string; readonly lane: number }
  | { readonly op: 'authorTrail'; readonly fromLane: number; readonly crossLanes: number; readonly intensity?: number }
  | { readonly op: 'eraseTrails' }
  | { readonly op: 'fireProjectile'; readonly projectileId: string; readonly lane: number; readonly x: number; readonly toX?: number };

/**
 * Comandos del jugador (ARCHITECTURE §4). Cada fase añade los suyos: `place`, `remove`, `castAbility`…
 * `pause` y `resume` los atiende la sesión al encolar (con el reloj parado no habría tick que los aplicara).
 */
export type GameCommand =
  | { readonly type: 'pause' }
  | { readonly type: 'resume' }
  /** Colocar un objeto de granja. Se valida otra vez al aplicarse en el tick. */
  | { readonly type: 'place'; readonly defId: string; readonly cell: { readonly row: number; readonly col: number } }
  /** Retirar el objeto de una casilla (sin devolución). */
  | { readonly type: 'remove'; readonly cell: { readonly row: number; readonly col: number } }
  /** Lanzar un poder de la familia; el objetivo depende de su `targeting`. */
  | { readonly type: 'castAbility'; readonly abilityId: string; readonly target?: AbilityTarget }
  /** Recoger una miga (clic, toque o paso del puntero). */
  | { readonly type: 'collectPickup'; readonly id: EntityId }
  | { readonly type: 'debug'; readonly op: DebugOp };
