import { GameError } from '../../engine/core/errors';
import type { Rng } from '../../engine/core/Rng';
import { createAnt } from '../ants/AntFactory';
import { ANT_STATES } from '../ants/AntRuntime';
import { CONTENT } from '../content/loadContent';
import { createProjectileHooks, fireProjectile } from '../projectiles';
import type { ProjectileHooks } from '../../engine/projectiles';
import { navigate } from '../ants/navigation';
import { BEHAVIORS } from '../ants/behaviors';
import { blockerAt } from '../ants/blocking';
import { applyTerrainSlow } from '../ants/terrain';
import { behaviorOf } from '../defenses/behaviors';
import type { DamageType } from '../../engine/combat';
import type { SimContext, SimSystem } from './SimContext';

/** Lo que el jugador (o el panel de depuración) pidió desde el tick anterior. */
export class CommandApplySystem implements SimSystem {
  readonly id = 'commandApply';
  private trailRng: Rng | null = null;

  update(_dt: number, ctx: SimContext): void {
    for (const cmd of ctx.commands.drain()) {
      if (cmd.type === 'place') {
        ctx.defenses.place(cmd.defId, cmd.cell); // se valida otra vez aquí: el estado pudo cambiar desde la pulsación
        continue;
      }
      if (cmd.type === 'remove') {
        ctx.defenses.remove(cmd.cell);
        continue;
      }
      if (cmd.type === 'castAbility') {
        const result = ctx.abilities.cast(cmd.abilityId, cmd.target, ctx);
        if (result.ok) ctx.events.queue('ability/cast', { abilityId: cmd.abilityId });
        else ctx.events.queue('ability/rejected', { abilityId: cmd.abilityId, reason: result.reason });
        continue;
      }
      if (cmd.type === 'collectPickup') {
        const pickup = ctx.world.get(cmd.id, 'pickup');
        if (pickup && !ctx.world.isPendingDestroy(cmd.id)) {
          ctx.wallet.add(pickup.value, 'crumb');
          ctx.rules.stats.crumbsCollected += 1;
          ctx.world.destroy(cmd.id);
          ctx.events.queue('crumb/collected', { id: cmd.id, value: pickup.value });
        }
        continue;
      }
      if (cmd.type !== 'debug') continue; // pause y resume los atiende la sesión al encolar
      const op = cmd.op;
      switch (op.op) {
        case 'spawnAnt':
          createAnt(ctx, op.antId, op.lane);
          break;
        case 'authorTrail': {
          this.trailRng ??= ctx.rng.fork('trail');
          const trail = ctx.trails.planCrossingPath(op.fromLane, op.crossLanes, this.trailRng, {
            intensity: op.intensity ?? ctx.balance.pheromone.avalancheIntensity,
            kind: 'level',
          });
          ctx.trails.author(trail, 'add');
          break;
        }
        case 'fireProjectile':
          fireProjectile(ctx, op.projectileId, { source: null, lane: op.lane, x: op.x, ...(op.toX !== undefined ? { toX: op.toX } : {}) });
          break;
        case 'eraseTrails':
          ctx.field.eraseAll('debug');
          break;
      }
    }
  }
}

/** Esperas y efectos activos de los poderes (lluvia, cosecha…). */
export class AbilitySystem implements SimSystem {
  readonly id = 'ability';
  update(dt: number, ctx: SimContext): void {
    ctx.abilities.update(dt, ctx, (abilityId) => ctx.events.queue('ability/ended', { abilityId }));
  }
}

/** Guion del nivel: oleadas, avalanchas con aviso, calma y director adaptativo. */
export class WaveSystem implements SimSystem {
  readonly id = 'wave';
  update(dt: number, ctx: SimContext): void {
    if (ctx.rules.finished) return;
    ctx.waves?.update(dt, ctx);
  }
}

/**
 * Reglas de la partida (GAME_DESIGN §10): derrota si el granero llega a 0; victoria cuando el guion terminó, no
 * queda nada por aparecer y no hay hormigas vivas (incluidas las que huyen). Solo con nivel.
 */
export class RulesSystem implements SimSystem {
  readonly id = 'rules';
  update(dt: number, ctx: SimContext): void {
    const { rules, world } = ctx;
    if (!rules.enabled || rules.finished) return;
    rules.time += dt;
    if (rules.hp <= 0) {
      ctx.events.queue('game/lost', { result: rules.finish('lost') });
      return;
    }
    if (ctx.waves?.finished !== true) return;
    for (const id of world.query('ant')) if (!world.isPendingDestroy(id)) return;
    ctx.events.queue('game/won', { result: rules.finish('won') });
  }
}

/** Reconstruye el índice de carriles (una vez por tick, tras aplicar comandos). */
export class LaneIndexSystem implements SimSystem {
  readonly id = 'laneIndex';
  update(_dt: number, ctx: SimContext): void {
    ctx.lanes.rebuild(ctx.world);
  }
}

/** Evaporación del campo. El depósito lo hace la navegación al cruzar el centro de casilla (MovementSystem). */
export class PheromoneSystem implements SimSystem {
  readonly id = 'pheromone';
  update(dt: number, ctx: SimContext): void {
    ctx.field.decay(dt, ctx.balance.pheromone.halfLife);
  }
}

/** Máquinas de estados de las hormigas. */
export class AiSystem implements SimSystem {
  readonly id = 'ai';
  update(dt: number, ctx: SimContext): void {
    ctx.ants.update(dt);
  }
}

/** Comportamientos de las defensas colocadas (productores, tiza…), en orden de creación. */
export class DefenseSystem implements SimSystem {
  readonly id = 'defense';
  update(dt: number, ctx: SimContext): void {
    const { world } = ctx;
    for (const id of world.query('kind', 'defense')) {
      const kind = world.get(id, 'kind');
      if (!kind || world.isPendingDestroy(id)) continue;
      const def = ctx.defenses.def(kind.defId);
      behaviorOf(def).update?.(ctx, id, def, dt);
    }
  }
}

/**
 * Avance, cambio de carril y navegación (SYSTEMS_SPECIFICATION §5 y §7.3).
 * - `x += dir · speed · speedMul · dt`.
 * - La decisión de carril se toma SOLO al cruzar el centro de una casilla y no mientras hay un cambio en curso.
 * - El cambio dura 1 casilla de `x`: el progreso es la distancia recorrida desde el centro donde empezó
 *   (independiente del paso de render). La hormiga cuenta en el carril de destino a partir de la mitad.
 * - La obrera deposita feromona al cruzar el centro, solo en la dirección tomada.
 */
export class MovementSystem implements SimSystem {
  readonly id = 'movement';
  private navRng: Rng | null = null;
  private readonly tieBreak = (): boolean => (this.navRng?.next() ?? 0) < 0.5;

  update(dt: number, ctx: SimContext): void {
    this.navRng ??= ctx.rng.fork('nav');
    const { world } = ctx;
    for (const id of world.query('mover', 'lanePos', 'ant', 'ai')) {
      const mover = world.get(id, 'mover');
      const pos = world.get(id, 'lanePos');
      const ant = world.get(id, 'ant');
      const ai = world.get(id, 'ai');
      if (!mover || !pos || !ant || !ai) continue;
      mover.prevX = pos.x;
      mover.prevLaneVisual = mover.laneVisual;
      if (ai.state !== ANT_STATES.walking && ai.state !== ANT_STATES.changingLane && ai.state !== ANT_STATES.attacking) continue;

      const prevX = pos.x;
      const x = prevX + mover.dir * mover.speed * mover.speedMul * dt;

      // Bloqueo: una hormiga terrestre se detiene si la casilla del punto de contacto (x − contactOffset) tiene una
      // defensa que bloquea. Todavía no hace daño (Fase 5): espera hasta que la retiren.
      if (pos.layer === 'ground' && mover.dir < 0 && blockerAt(ctx, mover.changing ? mover.laneTo : pos.lane, x - ctx.balance.lanes.contactOffset) !== null) {
        ctx.ants.request(id, ANT_STATES.attacking);
        continue;
      }
      if (ai.state === ANT_STATES.attacking) ctx.ants.request(id, mover.changing ? ANT_STATES.changingLane : ANT_STATES.walking);
      pos.x = x;

      if (mover.changing) {
        const t = Math.min(1, Math.abs(x - mover.changeStartX));
        mover.laneVisual = mover.laneFrom + (mover.laneTo - mover.laneFrom) * t;
        pos.lane = t >= ctx.balance.lanes.laneChangeAtMidpoint ? mover.laneTo : mover.laneFrom;
        if (t >= 1) {
          mover.changing = false;
          mover.laneVisual = mover.laneTo;
          pos.lane = mover.laneTo;
          ctx.ants.request(id, ANT_STATES.walking);
        }
      }

      // ¿Se cruzó el centro de alguna casilla (x = col + 0.5) en este paso?
      const a = Math.floor(prevX - 0.5);
      const b = Math.floor(x - 0.5);
      if (a === b || mover.changing) continue;
      const col = mover.dir < 0 ? a : b;
      if (col < 0 || col >= ctx.grid.cols) continue;
      const cell = { row: pos.lane, col };
      const decision = navigate(ctx, ant.navigation, cell, this.tieBreak, id);
      if (ant.leavesTrail) ctx.field.deposit(cell, decision.dir, ctx.balance.pheromone.workerDeposit, 'worker');
      if (decision.dir !== 'W' && decision.targetRow !== pos.lane) {
        mover.changing = true;
        mover.laneFrom = pos.lane;
        mover.laneTo = decision.targetRow;
        mover.changeStartX = col + 0.5;
        ctx.ants.request(id, ANT_STATES.changingLane);
        ctx.events.queue('ant/laneChanging', { id, from: pos.lane, to: decision.targetRow });
        // Progreso inicial (la hormiga ya pasó un poco del centro en este mismo paso).
        const t = Math.min(1, Math.abs(x - mover.changeStartX));
        mover.laneVisual = mover.laneFrom + (mover.laneTo - mover.laneFrom) * t;
      }
    }
  }
}

export { blockerAt };

const CONTACT_PROBE = 0.01;

/** Las hormigas detenidas ante una defensa la muerden cada `cooldown` segundos (daño × multiplicador por etiqueta). */
export class AttackSystem implements SimSystem {
  readonly id = 'attack';
  update(dt: number, ctx: SimContext): void {
    const { world } = ctx;
    for (const id of world.query('ant', 'attacker', 'lanePos', 'ai')) {
      const attacker = world.get(id, 'attacker');
      const pos = world.get(id, 'lanePos');
      const ai = world.get(id, 'ai');
      if (!attacker || !pos || ai?.state !== ANT_STATES.attacking || world.isPendingDestroy(id)) continue;
      if (ctx.status.blocksActions(world, id)) continue; // aturdida: no muerde
      if (attacker.acc < attacker.cooldown) attacker.acc += dt;
      if (attacker.acc < attacker.cooldown) continue;
      // La hormiga se detiene justo en el borde de la casilla (x − contactOffset = col + 1): se sondea un poco más allá.
      const target = blockerAt(ctx, pos.lane, pos.x - ctx.balance.lanes.contactOffset - CONTACT_PROBE);
      if (target === null) continue;
      attacker.acc = 0;
      let mul = 1;
      const tags = world.get(target, 'tags');
      if (tags) for (const [tag, m] of Object.entries(attacker.multipliersVsTags)) if (tags.set.has(tag)) mul *= m;
      ctx.damage.enqueue({
        source: id,
        target,
        amount: attacker.damage * mul,
        type: 'physical',
        delivery: 'melee',
        canHitAir: attacker.canHitAir,
        canHitUnder: attacker.canHitUnder,
      });
    }
  }
}

/** Avanza los estados (daño periódico, caducidad) y fija `mover.speedMul`. Antes del movimiento. */
export class StatusSystem implements SimSystem {
  readonly id = 'status';
  update(dt: number, ctx: SimContext): void {
    ctx.status.update(ctx.world, dt, (target, amount, type) => {
      ctx.damage.enqueue({ source: 'env', target, amount, type: type as DamageType, delivery: 'global', canHitAir: true, canHitUnder: true });
    });
    applyTerrainSlow(ctx);
  }
}

/** Ganchos de cada tipo de hormiga (cavar, escupir…) justo antes de moverse. Olvida la memoria de las que ya no existen. */
export class AntBehaviorSystem implements SimSystem {
  readonly id = 'antBehavior';
  update(dt: number, ctx: SimContext): void {
    const { world } = ctx;
    for (const id of world.query('kind', 'ant')) {
      const kind = world.get(id, 'kind');
      if (!kind || world.isPendingDestroy(id)) continue;
      const behavior = BEHAVIORS[(world.get(id, 'ant')?.behavior ?? 'obrera') as keyof typeof BEHAVIORS];
      if (behavior?.update) behavior.update(ctx, id, ctx.content.getById(CONTENT.ants, kind.defId), dt);
    }
    for (const id of ctx.antMemory.keys()) if (!world.isAlive(id)) ctx.antMemory.delete(id);
  }
}

/** Mueve los proyectiles; los impactos encolan daño y estados que `CombatSystem` resuelve en este mismo tick. */
export class ProjectileSystem implements SimSystem {
  readonly id = 'projectile';
  private hooks: ProjectileHooks | null = null;
  update(dt: number, ctx: SimContext): void {
    this.hooks ??= createProjectileHooks(ctx);
    ctx.projectiles.update(dt, this.hooks);
  }
}

/** Resuelve todos los golpes del tick (orden fijo, §8) y retira lo que cae: defensas destruidas y hormigas muertas. */
export class CombatSystem implements SimSystem {
  readonly id = 'combat';
  update(_dt: number, ctx: SimContext): void {
    const { world } = ctx;
    for (const r of ctx.damage.resolveAll(world)) {
      if (r.outcome === 'damaged' || r.outcome === 'blocked') {
        ctx.events.queue('damage/dealt', { target: r.packet.target, amount: r.dealt, type: r.packet.type, blocked: r.outcome === 'blocked' });
      }
      if (!r.killed) continue;
      const kind = world.get(r.packet.target, 'kind');
      if (kind?.kind === 'defense') {
        const cell = world.get(r.packet.target, 'cell');
        if (!cell) continue;
        const where = { row: cell.row, col: cell.col };
        ctx.defenses.remove(where);
        ctx.events.queue('defense/destroyed', { id: r.packet.target, defId: kind.defId, cell: where });
      } else {
        world.destroy(r.packet.target); // DeathSystem suelta la miga y avisa
      }
    }
  }
}

/** Las migas sin recoger caducan tras `economy.crumbTtl` (la recogida llega con la economía, Fase 6). */
export class PickupSystem implements SimSystem {
  readonly id = 'pickup';
  update(dt: number, ctx: SimContext): void {
    const { world } = ctx;
    for (const id of world.query('pickup')) {
      const pickup = world.get(id, 'pickup');
      if (!pickup || world.isPendingDestroy(id)) continue;
      pickup.ttl -= dt;
      if (pickup.ttl <= 0) {
        world.destroy(id);
        ctx.events.queue('crumb/expired', { id });
      }
    }
  }
}

/** Una hormiga que llega a x ≤ 0 alcanzó el granero: avisa y desaparece (el daño al granero lo aplicarán las reglas, Fase 6). */
export class GranarySystem implements SimSystem {
  readonly id = 'granary';
  update(_dt: number, ctx: SimContext): void {
    const { world } = ctx;
    for (const id of world.query('lanePos', 'ant', 'mover')) {
      const pos = world.get(id, 'lanePos');
      const ant = world.get(id, 'ant');
      if (!pos || !ant || world.isPendingDestroy(id)) continue;
      if (pos.x > 0) continue;
      ctx.ants.request(id, ANT_STATES.reachedGranary);
      ctx.events.queue('ant/reachedGranary', { id, damage: ant.granaryDamage });
      ctx.rules.damageGranary(ant.granaryDamage);
      ctx.events.queue('granary/damaged', { amount: ant.granaryDamage, hp: ctx.rules.hp, max: ctx.rules.max });
      world.destroy(id);
    }
  }
}

/** Elimina de verdad las entidades marcadas y avisa a las vistas. */
export class DeathSystem implements SimSystem {
  readonly id = 'death';

  /** Suelta las migas de la hormiga; `carried` (granos robados) cae también como migas de `crumbValue`. */
  private dropCrumbs(ctx: SimContext, antId: string, lane: number, x: number, carried = 0): void {
    const def = ctx.content.getById(CONTENT.ants, antId);
    const extra = Math.floor(carried / ctx.balance.economy.crumbValue);
    for (let i = 0; i < def.dropsCrumbs + extra; i++) {
      const crumb = ctx.world.create();
      const value = ctx.balance.economy.crumbValue;
      ctx.world.add(crumb, 'kind', { kind: 'pickup', defId: 'miga' });
      ctx.world.add(crumb, 'lanePos', { lane, x, layer: 'ground' });
      ctx.world.add(crumb, 'pickup', { value, ttl: ctx.balance.economy.crumbTtl });
      ctx.events.queue('crumb/dropped', { id: crumb, lane, x, value });
    }
  }

  update(_dt: number, ctx: SimContext): void {
    const { world } = ctx;
    const doomed = world.query('kind').filter((id) => world.isPendingDestroy(id));
    for (const id of doomed) {
      const kind = world.get(id, 'kind');
      if (kind?.kind === 'defense') {
        const cell = world.get(id, 'cell');
        if (cell) ctx.events.queue('defense/removed', { id, defId: kind.defId, cell: { row: cell.row, col: cell.col } });
      } else if (kind?.kind === 'ant') {
        const health = world.get(id, 'health');
        const pos = world.get(id, 'lanePos');
        if (health && health.hp <= 0 && pos) {
          ctx.events.queue('ant/died', { id, typeId: kind.defId, lane: pos.lane, x: pos.x });
          ctx.rules.stats.antsDefeated += 1;
          this.dropCrumbs(ctx, kind.defId, pos.lane, pos.x, ctx.antMemory.get(id)?.carrying ?? 0);
        }
        ctx.events.queue('ant/removed', { id });
      }
    }
    world.flushDestroyed();
  }
}

/** Último sistema del tick: agrupa los cambios del campo y entrega los eventos en cola a la presentación. */
export class EventFlushSystem implements SimSystem {
  readonly id = 'eventFlush';
  update(_dt: number, ctx: SimContext): void {
    const dirty = ctx.field.dirty();
    if (dirty.size > 0) {
      const cells = [...dirty].map((i) => ctx.field.cellOfIndex(i));
      ctx.field.clearDirty();
      ctx.events.queue('pheromone/changed', { cells });
    }
    ctx.events.flush();
  }
}

export function assertUnique(systems: readonly SimSystem[]): void {
  const seen = new Set<string>();
  for (const s of systems) {
    if (seen.has(s.id)) throw new GameError('pipeline/duplicate', `Sistema repetido en el pipeline: ${s.id}`, { id: s.id });
    seen.add(s.id);
  }
}
