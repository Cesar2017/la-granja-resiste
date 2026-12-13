import { GameError } from '../../engine/core/errors';
import type { CellCoord } from '../../engine/grid/Grid';
import type { EntityId, World } from '../../engine/world';
import type { DefenseDef, ImplementedDefenseBehavior } from '../content/schemas/defenses';
import type { PheromoneField } from '../pheromones';
import type { SimContext } from '../session/SimContext';
import { aura, catapult, explode, laneShooter, pouncer, pusher, scarer, thorns, trap } from './activeBehaviors';
import { numberParam, optionalNumber } from './params';

export { numberParam };

/** Lo mínimo que necesitan los ganchos de creación y retirada (los usa el servicio de colocación). */
export interface DefenseHookContext {
  readonly world: World;
  readonly field: PheromoneField;
}

/**
 * Comportamiento de defensa por id (SYSTEMS_SPECIFICATION §9). Cada fase registra los suyos: la Fase 4 trae
 * `producer`, `wall`, `chalk` y deja `melee` (gallina) colocable pero inerte hasta el combate de la Fase 5.
 */
export interface DefenseBehavior {
  onCreate?(ctx: DefenseHookContext, id: EntityId, def: DefenseDef, cell: CellCoord): void;
  onRemove?(ctx: DefenseHookContext, id: EntityId, def: DefenseDef, cell: CellCoord): void;
  update?(ctx: SimContext, id: EntityId, def: DefenseDef, dt: number): void;
}

const producer: DefenseBehavior = {
  onCreate({ world }, id, def) {
    world.add(id, 'producer', { every: numberParam(def, 'every'), amount: numberParam(def, 'amount'), acc: 0 });
  },
  update(ctx, id, def, dt) {
    const p = ctx.world.get(id, 'producer');
    if (!p) return;
    // Los cultivos rinden más en surco (`furrowBonus`, p. ej. 1,5): es lo que hace valioso ese terreno.
    const cell = ctx.world.get(id, 'cell');
    const furrow = cell !== undefined && ctx.grid.terrain(cell).id === 'surco' ? optionalNumber(def, 'furrowBonus', 1) : 1;
    p.acc += dt * ctx.mods.producerMul * furrow;
    while (p.acc >= p.every) {
      p.acc -= p.every;
      ctx.wallet.add(p.amount, 'producer');
      ctx.events.queue('defense/produced', { id, amount: p.amount });
    }
  },
};

/** La tiza borra la feromona de su casilla en cada tick e impide depositarla; el desvío lo aplica `navigate`. */
const chalk: DefenseBehavior = {
  onCreate({ field }, _id, _def, cell) {
    field.setBlockedDeposit(cell, true);
    field.erase([cell], 'chalk');
  },
  update(ctx, id) {
    const cell = ctx.world.get(id, 'cell');
    if (cell) ctx.field.erase([cell], 'chalk');
  },
  onRemove({ field }, _id, _def, cell) {
    field.setBlockedDeposit(cell, false);
  },
};

/** Picotazo de la gallina: golpea a la hormiga terrestre más cercana por delante, dentro de su alcance. */
const melee: DefenseBehavior = {
  onCreate({ world }, id, def) {
    world.add(id, 'attacker', {
      damage: numberParam(def, 'damage'),
      cooldown: numberParam(def, 'cooldown'),
      acc: numberParam(def, 'cooldown'),
      type: 'peck',
      delivery: def.params.delivery === 'melee' ? 'melee' : 'frontal',
      canHitAir: false,
      canHitUnder: false,
      multipliersVsTags: {},
    });
  },
  update(ctx, id, def, dt) {
    const attacker = ctx.world.get(id, 'attacker');
    const cell = ctx.world.get(id, 'cell');
    if (!attacker || !cell) return;
    if (attacker.acc < attacker.cooldown) attacker.acc += dt;
    if (attacker.acc < attacker.cooldown) return;
    const reach = numberParam(def, 'range') + 0.5;
    const from = cell.col + 0.5;
    let best: EntityId | null = null;
    let bestX = Infinity;
    for (const target of ctx.lanes.inRange(cell.row, from, from + reach, (t) => ctx.world.get(t, 'faction')?.side === 'colony', 'ground')) {
      const x = ctx.world.get(target, 'lanePos')?.x ?? Infinity;
      if (x < bestX) {
        bestX = x;
        best = target;
      }
    }
    if (best === null) return;
    attacker.acc = 0;
    ctx.damage.enqueue({ source: id, target: best, amount: attacker.damage, type: 'peck', delivery: attacker.delivery === 'melee' ? 'melee' : 'frontal', canHitAir: false, canHitUnder: false });
  },
};

const REGISTRY: Readonly<Record<ImplementedDefenseBehavior, DefenseBehavior>> = {
  producer,
  wall: {},
  melee,
  chalk,
  lane_shooter: laneShooter,
  catapult,
  aura,
  trap,
  pouncer,
  pusher,
  scare: scarer,
  thorns,
  explode,
};

/** Comportamiento registrado de una defensa; falla con un error claro si el catálogo lo declara pero aún no existe. */
export function behaviorOf(def: DefenseDef): DefenseBehavior {
  const b = (REGISTRY as Readonly<Record<string, DefenseBehavior | undefined>>)[def.behavior];
  if (!b) throw new GameError('defense/unsupported', `Comportamiento de defensa no implementado: ${def.behavior}`, { id: def.id, behavior: def.behavior });
  return b;
}
