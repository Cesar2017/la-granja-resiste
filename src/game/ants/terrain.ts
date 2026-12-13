import type { EntityId } from '../../engine/world';
import type { ContentRegistry } from '../../engine/data/ContentRegistry';
import { CONTENT } from '../content/loadContent';
import type { SimContext } from '../session/SimContext';

/** Lentitud con lluvia por terreno (`wetVariant.slowMagnitude`), calculada una vez por contenido. */
const wetSlow = new WeakMap<ContentRegistry, ReadonlyMap<string, number>>();
function wetMagnitudes(content: ContentRegistry): ReadonlyMap<string, number> {
  let map = wetSlow.get(content);
  if (!map) {
    map = new Map(content.get(CONTENT.terrain).flatMap((t) => (t.wetVariant ? [[t.id, t.wetVariant.slowMagnitude] as const] : [])));
    wetSlow.set(content, map);
  }
  return map;
}

/** Puentes juntas en una casilla para tapar su barro o agua (provisional, GAME_DESIGN §ants: «3 o más»). */
export const BRIDGE_SIZE = 3;

/**
 * Terreno lento (charco, barro): las hormigas terrestres avanzan a `1 − magnitud`.
 * Las Puente lo cruzan sin frenar, y si hay `BRIDGE_SIZE` o más Puente en la misma casilla forman una pasarela que
 * también deja cruzar a las demás. Se aplica después de los estados, que fijan `mover.speedMul` cada tick.
 */
export function applyTerrainSlow(ctx: SimContext): void {
  const { world } = ctx;
  const wet = ctx.flags.has('wet');
  for (const id of world.query('mover', 'lanePos', 'ant')) {
    const pos = world.get(id, 'lanePos');
    const mover = world.get(id, 'mover');
    if (!pos || !mover || pos.layer !== 'ground' || world.isPendingDestroy(id)) continue;
    const cell = { row: pos.lane, col: Math.floor(pos.x) };
    if (!ctx.grid.inBounds(cell)) continue;
    const terrain = ctx.grid.terrain(cell);
    if (!terrain.slow) continue;
    if (world.get(id, 'tags')?.set.has('puente')) continue;
    const isBridge = (other: EntityId): boolean => world.get(other, 'tags')?.set.has('puente') === true;
    if (ctx.lanes.inRange(pos.lane, cell.col, cell.col + 1, isBridge, 'ground').length >= BRIDGE_SIZE) continue;
    // Con la marca `wet` (lluvia del escenario o del poder) el charco queda lleno: `wetVariant` lo frena más.
    const magnitude = wet ? wetMagnitudes(ctx.content).get(terrain.id) ?? terrain.slow.magnitude : terrain.slow.magnitude;
    mover.speedMul *= 1 - magnitude;
  }
}
