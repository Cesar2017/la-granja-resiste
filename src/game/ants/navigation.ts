import { GameError } from '../../engine/core/errors';
import type { EntityId } from '../../engine/world';
import { CONTENT } from '../content/loadContent';
import type { CellCoord } from '../../engine/grid/Grid';
import { decideNavigation, type NavigationDecision } from '../pheromones';
import type { SimContext } from '../session/SimContext';

const STRAIGHT = (row: number): NavigationDecision => ({ dir: 'W', targetRow: row, score: 0 });

/**
 * Línea de tiza (SYSTEMS_SPECIFICATION §7.4): fuerza el desvío al carril vecino de arriba (o al de abajo si está en
 * el borde o el de arriba no es transitable). En la columna del granero no hay sitio para desviarse.
 */
function chalkDivert(ctx: SimContext, cell: CellCoord): NavigationDecision | null {
  if (cell.col <= 0) return null;
  const id = ctx.grid.occupant(cell);
  if (id === null || ctx.world.get(id, 'defense')?.behavior !== 'chalk') return null;
  if (ctx.lanes.canEnterLane(cell.row - 1, cell.col)) return { dir: 'NW', targetRow: cell.row - 1, score: 1 };
  if (ctx.lanes.canEnterLane(cell.row + 1, cell.col)) return { dir: 'SW', targetRow: cell.row + 1, score: 1 };
  return null;
}

/**
 * Ladrona (`seek_target`): búsqueda en anchura por la cuadrícula hasta la casilla de delante del objetivo más cercano
 * (`params.target`, el molino). Cada paso va al oeste o cambia de carril al avanzar una columna; las defensas que
 * bloquean son paredes salvo el propio objetivo. Se recalcula en cada centro de casilla, así que si el molino
 * desaparece o aparece otro, cambia de plan. Sin objetivo alcanzable sigue recta. Orden fijo (W, NW, SW): determinista.
 */
function seekTarget(ctx: SimContext, id: EntityId, cell: CellCoord): NavigationDecision {
  const kind = ctx.world.get(id, 'kind');
  const raw = kind ? ctx.content.getById(CONTENT.ants, kind.defId).params.target : undefined;
  const target = typeof raw === 'string' ? raw : 'molino_viento';
  const { rows, cols } = ctx.grid;
  const goals = new Set<number>();
  for (const d of ctx.world.query('defense', 'kind', 'cell')) {
    const k = ctx.world.get(d, 'kind');
    const c = ctx.world.get(d, 'cell');
    if (k?.defId !== target || !c || ctx.world.isPendingDestroy(d)) continue;
    goals.add(c.row * cols + Math.min(cols - 1, c.col + 1));
  }
  if (goals.size === 0) return STRAIGHT(cell.row);
  const wall = (row: number, col: number): boolean => {
    const occ = ctx.grid.occupant({ row, col });
    if (occ === null || ctx.world.isPendingDestroy(occ)) return false;
    return ctx.world.get(occ, 'defense')?.blocks === true && ctx.world.get(occ, 'kind')?.defId !== target;
  };
  const start = cell.row * cols + cell.col;
  if (goals.has(start)) return STRAIGHT(cell.row);
  const first = new Map<number, { dir: 'W' | 'NW' | 'SW'; row: number }>();
  const seen = new Set<number>([start]);
  const queue: number[] = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] ?? start;
    const row = Math.floor(cur / cols);
    const col = cur % cols;
    if (col === 0) continue;
    for (const [dir, dr] of [['W', 0], ['NW', -1], ['SW', 1]] as const) {
      const r = row + dr;
      const key = r * cols + (col - 1);
      if (r < 0 || r >= rows || seen.has(key) || !ctx.lanes.canEnterLane(r, col - 1) || wall(r, col - 1)) continue;
      seen.add(key);
      first.set(key, cur === start ? { dir, row: r } : (first.get(cur) ?? { dir, row: r }));
      if (goals.has(key)) {
        const step = first.get(key);
        return step ? { dir: step.dir, targetRow: step.row, score: 1 } : STRAIGHT(cell.row);
      }
      queue.push(key);
    }
  }
  return STRAIGHT(cell.row);
}

/**
 * Estrategias de navegación por id (`ants.json › navigation`). El movimiento es único; cada tipo solo elige estrategia.
 * `tieBreak` decide entre dos rastros laterales iguales (lo aporta la simulación con su RNG).
 */
export function navigate(ctx: SimContext, strategy: string, cell: CellCoord, tieBreak: () => boolean, id?: EntityId): NavigationDecision {
  const chalked = chalkDivert(ctx, cell);
  if (chalked) return chalked;
  switch (strategy) {
    case 'straight':
      return STRAIGHT(cell.row);
    case 'seek_target':
      // Huyendo (ya robó) o sin identidad: recta; si no, al molino más cercano.
      if (id === undefined || ctx.antMemory.get(id)?.fleeing === true) return STRAIGHT(cell.row);
      return seekTarget(ctx, id, cell);
    case 'pheromone': {
      // En la columna del granero no hay sitio para un cambio de carril: se llega recto.
      if (cell.col <= 0) return STRAIGHT(cell.row);
      return decideNavigation(
        ctx.field,
        cell,
        { followThreshold: ctx.balance.pheromone.followThreshold, straightBias: ctx.balance.pheromone.straightBias },
        (row) => ctx.lanes.canEnterLane(row, cell.col),
        tieBreak,
      );
    }
    default:
      throw new GameError('nav/unsupported', `Estrategia de navegación no implementada: ${strategy}`, { strategy });
  }
}
