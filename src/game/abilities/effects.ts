import type { AbilityEffect, ActiveAbility } from '../../engine/abilities';
import type { CellCoord } from '../../engine/grid/Grid';
import type { SimContext } from '../session/SimContext';

/** Objetivo de un poder: un carril (perro), una casilla de origen y otra de destino (mano de la abuela). */
export interface AbilityTarget {
  readonly lane?: number;
  readonly cell?: CellCoord;
  readonly to?: CellCoord;
}

type Effect = AbilityEffect<SimContext, AbilityTarget>;

const num = (params: Readonly<Record<string, unknown>>, key: string, fallback: number): number => {
  const v = params[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
};

/** Cada cuánto se renueva un estado global sobre las hormigas (cubre también a las que aparecen durante el efecto). */
const GLOBAL_REFRESH = 0.25;

/** lluvia, gallo: un estado sobre todas las hormigas, existentes y nuevas, mientras dura; opcionalmente una marca de entorno. */
const globalStatus: Effect = {
  id: 'global_status',
  validate: () => true,
  apply(_target, params, ctx) {
    const status = String(params.status);
    const magnitude = typeof params.magnitude === 'number' ? params.magnitude : undefined;
    const value = magnitude === undefined ? undefined : 1 - magnitude;
    const flag = typeof params.envFlag === 'string' ? params.envFlag : null;
    if (flag) ctx.flags.add(flag);
    const fx: ActiveAbility<SimContext> = {
      remaining: num(params, 'duration', 1),
      update(_dt, c) {
        for (const id of c.world.query('ant', 'status')) {
          if (c.world.isPendingDestroy(id)) continue;
          c.status.apply(c.world, id, { id: status, duration: GLOBAL_REFRESH, value });
        }
      },
      end(c) {
        if (flag && !c.permanentFlags.has(flag)) c.flags.delete(flag);
      },
    };
    // Primer contacto inmediato: no esperar al siguiente tick.
    fx.update?.(0, ctx);
    return fx;
  },
};

/** Humo del fogón: toda la feromona a cero. */
const pheromoneClear: Effect = {
  id: 'pheromone_clear',
  validate: () => true,
  apply(_target, _params, ctx) {
    ctx.field.eraseAll('smoke');
  },
};

/** Cosecha: los productores rinden `multiplier` veces durante `duration`. */
const producerMultiplier: Effect = {
  id: 'producer_multiplier',
  validate: () => true,
  apply(_target, params, ctx) {
    ctx.mods.producerMul = num(params, 'multiplier', 2);
    return {
      remaining: num(params, 'duration', 15),
      end(c) {
        c.mods.producerMul = 1;
      },
    };
  },
};

/** Perro pastor (Q5): empuja hasta la cola del nido a las hormigas no jefas del carril elegido. */
const laneSweep: Effect = {
  id: 'lane_sweep',
  validate: (target, _params, ctx) => target?.lane !== undefined && Number.isInteger(target.lane) && target.lane >= 0 && target.lane < ctx.grid.rows,
  apply(target, _params, ctx) {
    const lane = target?.lane;
    if (lane === undefined) return;
    ctx.lanes.rebuild(ctx.world);
    for (const id of ctx.lanes.inLane(lane)) {
      const tags = ctx.world.get(id, 'tags');
      if (ctx.world.get(id, 'faction')?.side !== 'colony' || tags?.set.has('jefa')) continue;
      const pos = ctx.world.get(id, 'lanePos');
      const mover = ctx.world.get(id, 'mover');
      if (!pos) continue;
      pos.x = ctx.grid.cols;
      if (mover) mover.prevX = pos.x;
    }
    ctx.events.queue('ability/laneSwept', { lane });
  },
};

/** Mano de la abuela: mueve un objeto ya puesto a otra casilla válida y libre, conservando su salud. */
const moveDefense: Effect = {
  id: 'move_defense',
  validate: (target, _params, ctx) => (target?.cell && target.to ? ctx.defenses.canMove(target.cell, target.to).ok : false),
  apply(target, _params, ctx) {
    if (target?.cell && target.to) ctx.defenses.move(target.cell, target.to);
  },
};

export const ABILITY_EFFECTS: Readonly<Record<string, Effect>> = {
  global_status: globalStatus,
  pheromone_clear: pheromoneClear,
  producer_multiplier: producerMultiplier,
  lane_sweep: laneSweep,
  move_defense: moveDefense,
};
