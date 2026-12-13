import type { EntityId } from '../../engine/world';
import type { SimContext } from '../session/SimContext';

/** Defensa que bloquea en el carril y el punto `x` dados (o null). Los contactos fuera del tablero no bloquean. */
export function blockerAt(ctx: SimContext, lane: number, x: number): EntityId | null {
  const col = Math.floor(x);
  const cell = { row: lane, col };
  if (!ctx.grid.inBounds(cell)) return null;
  const id = ctx.grid.occupant(cell);
  if (id === null || ctx.world.isPendingDestroy(id)) return null;
  return ctx.world.get(id, 'defense')?.blocks ? id : null;
}
