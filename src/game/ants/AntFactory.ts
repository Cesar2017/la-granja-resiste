import { GameError } from '../../engine/core/errors';
import type { EntityId } from '../../engine/world';
import { CONTENT } from '../content/loadContent';
import type { AntDef } from '../content/schemas/ants';
import type { SimContext } from '../session/SimContext';
import { BEHAVIORS } from './behaviors';

/** Crea una hormiga en `lane` a la distancia `x` (casillas; el nido está en `cols`). Emite `ant/spawned`. */
export function createAnt(ctx: SimContext, antId: string, lane: number, x: number = ctx.grid.cols): EntityId {
  const def = findAnt(ctx, antId);
  if (!ctx.lanes.canEnterLane(lane, x)) throw new GameError('ant/bad_lane', `Carril inválido para crear "${antId}"`, { lane, rows: ctx.lanes.lanes });
  const { world } = ctx;
  const id = world.create();
  world.add(id, 'kind', { kind: 'ant', defId: def.id });
  world.add(id, 'lanePos', { lane, x, layer: def.layer });
  world.add(id, 'health', { hp: def.health, max: def.health });
  world.add(id, 'faction', { side: 'colony' });
  world.add(id, 'status', { list: [], immune: new Set(def.immunities) });
  world.add(id, 'tags', { set: new Set(def.tags) });
  if (def.bite) {
    world.add(id, 'attacker', {
      damage: def.bite.damage,
      cooldown: def.bite.cooldown,
      acc: def.bite.cooldown, // el primer mordisco es inmediato al llegar al contacto
      type: 'physical',
      delivery: 'melee',
      canHitAir: false,
      canHitUnder: false,
      multipliersVsTags: def.bite.multipliersVsTags,
    });
  }
  world.add(id, 'ant', { granaryDamage: def.granaryDamage, navigation: def.navigation, leavesTrail: def.leavesTrail, behavior: def.behavior });
  world.add(id, 'mover', {
    speed: def.speed,
    speedMul: 1,
    dir: -1,
    laneVisual: lane,
    prevX: x,
    prevLaneVisual: lane,
    changing: false,
    laneFrom: lane,
    laneTo: lane,
    changeStartX: x,
  });
  BEHAVIORS[def.behavior as keyof typeof BEHAVIORS]?.onCreate?.(ctx, id, def);
  ctx.ants.register(id);
  ctx.events.queue('ant/spawned', { id, typeId: def.id, lane, x });
  return id;
}

export function findAnt(ctx: SimContext, antId: string): AntDef {
  return ctx.content.getById(CONTENT.ants, antId);
}
