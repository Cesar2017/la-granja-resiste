import type { EntityId } from '../../engine/world';
import type { ProjectileHooks, ProjectileState } from '../../engine/projectiles';
import { CONTENT } from '../content/loadContent';
import type { ProjectileDef } from '../content/schemas/projectiles';
import type { SimContext } from '../session/SimContext';

export function projectileDef(ctx: SimContext, id: string): ProjectileDef {
  return ctx.content.getById(CONTENT.projectiles, id);
}

/** Dispara `defId` desde `(lane, x)`. Lineal: hacia el nido; parabólico: aterriza en `toX`; teledirigido: persigue a `target`. */
export function fireProjectile(
  ctx: SimContext,
  defId: string,
  o: { source: EntityId | null; lane: number; x: number; dir?: -1 | 1; target?: EntityId | null; toX?: number },
): ProjectileState {
  const def = projectileDef(ctx, defId);
  const p = ctx.projectiles.spawn(
    { id: def.id, trajectory: def.trajectory, speed: def.speed, pierce: def.pierce, maxLifetime: def.maxLifetime, arcHeight: def.arcHeight },
    { lane: o.lane, x: o.x, dir: o.dir ?? 1, source: o.source, ...(o.target !== undefined ? { target: o.target } : {}), ...(o.toX !== undefined ? { toX: o.toX } : {}) },
  );
  ctx.events.queue('projectile/spawned', { id: p.id, defId, lane: o.lane, x: o.x, ...(o.source !== null ? { source: o.source } : {}) });
  return p;
}

/** ¿Es una hormiga viva que este proyectil puede golpear? */
function hittable(ctx: SimContext, def: ProjectileDef, id: EntityId): boolean {
  const { world } = ctx;
  if (world.isPendingDestroy(id) || world.get(id, 'faction')?.side !== 'colony') return false;
  if ((world.get(id, 'health')?.hp ?? 0) <= 0) return false;
  const layer = world.get(id, 'lanePos')?.layer;
  if (layer === 'under') return false; // la excavadora enterrada no se puede apuntar
  if (def.onlyAir) return layer === 'air';
  return layer !== 'air' || def.canHitAir;
}

/** Primera defensa viva (la más cercana a quien dispara) en las casillas que cruza el proyectil entre `fromX` y `toX`. */
function defenseBetween(ctx: SimContext, p: ProjectileState, fromX: number, toX: number): EntityId | null {
  const lo = Math.floor(Math.min(fromX, toX));
  const hi = Math.floor(Math.max(fromX, toX));
  for (let col = p.dir === -1 ? hi : lo; p.dir === -1 ? col >= lo : col <= hi; col += p.dir === -1 ? -1 : 1) {
    const id = ctx.grid.inBounds({ row: p.lane, col }) ? ctx.grid.occupant({ row: p.lane, col }) : null;
    if (id === null || p.hitIds.includes(id) || ctx.world.isPendingDestroy(id) || (ctx.world.get(id, 'health')?.hp ?? 0) <= 0) continue;
    return id;
  }
  return null;
}

/** Ganchos que conectan la simulación de proyectiles con el mundo (objetivos, daño y estados). */
export function createProjectileHooks(ctx: SimContext): ProjectileHooks {
  const { world } = ctx;
  const target = (p: ProjectileState, id: EntityId): void => {
    const def = projectileDef(ctx, p.defId);
    let amount = def.damage;
    const tags = world.get(id, 'tags');
    if (tags) for (const [tag, m] of Object.entries(def.multipliersVsTags)) if (tags.set.has(tag)) amount *= m;
    ctx.damage.enqueue({ source: p.source ?? 'env', target: id, amount, type: def.type, delivery: def.delivery, canHitAir: def.canHitAir, canHitUnder: false });
    for (const h of def.onHit) {
      if (ctx.status.apply(world, id, h) === 'applied') ctx.events.queue('status/applied', { target: id, status: h.id });
    }
  };
  return {
    hitBetween(p, fromX, toX) {
      const def = projectileDef(ctx, p.defId);
      if (def.targetsDefenses) return defenseBetween(ctx, p, fromX, toX);
      let best: EntityId | null = null;
      let bestX = p.dir === 1 ? Infinity : -Infinity;
      for (const id of ctx.lanes.inRange(p.lane, fromX, toX, (t) => hittable(ctx, def, t) && !p.hitIds.includes(t))) {
        const x = world.get(id, 'lanePos')?.x ?? 0;
        if (p.dir === 1 ? x < bestX : x > bestX) {
          bestX = x;
          best = id;
        }
      }
      return best;
    },
    positionOf(id) {
      const pos = world.get(id, 'lanePos');
      if (!pos || world.isPendingDestroy(id) || (world.get(id, 'health')?.hp ?? 0) <= 0) return null;
      return { lane: pos.lane, x: pos.x };
    },
    retarget(p) {
      const def = projectileDef(ctx, p.defId);
      return ctx.lanes.firstAhead(p.lane, p.x - 0.5, 1, (t) => hittable(ctx, def, t));
    },
    impact(p, hit) {
      const def = projectileDef(ctx, p.defId);
      const aoe = def.aoe !== undefined && hit === null;
      ctx.events.queue('projectile/hit', { id: p.id, defId: p.defId, lane: p.lane, x: p.x, target: hit, aoe });
      if (hit !== null) {
        target(p, hit);
        return;
      }
      if (!def.aoe) return;
      for (const id of ctx.lanes.inArea(Math.round(p.lane), p.x, def.aoe.radius, (t) => hittable(ctx, def, t))) {
        const pos = world.get(id, 'lanePos');
        if (!pos) continue;
        const dist = Math.min(1, Math.max(Math.abs(pos.lane - p.lane), Math.abs(pos.x - p.x)) / def.aoe.radius);
        ctx.damage.enqueue({ source: p.source ?? 'env', target: id, amount: def.damage * (1 - def.aoe.falloff * dist), type: def.type, delivery: def.delivery, canHitAir: def.canHitAir, canHitUnder: false });
        for (const h of def.onHit) {
          if (ctx.status.apply(world, id, h) === 'applied') ctx.events.queue('status/applied', { target: id, status: h.id });
        }
      }
    },
    expire(p) {
      ctx.events.queue('projectile/expired', { id: p.id, defId: p.defId });
    },
  };
}
