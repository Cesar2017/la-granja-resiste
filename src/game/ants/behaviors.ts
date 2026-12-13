import { action, condition, selector, sequence, type BtNode } from '../../engine/ai';
import type { Rng } from '../../engine/core/Rng';
import type { EntityId } from '../../engine/world';
import { ANT_STATES } from './AntRuntime';
import { createAnt } from './AntFactory';
import { blockerAt } from './blocking';
import { KNOWN_BEHAVIORS, type AntDef } from '../content/schemas/ants';
import { fireProjectile } from '../projectiles';
import type { SimContext } from '../session/SimContext';

/** Memoria de las hormigas con comportamiento propio (excavadora, ácida). Vive en `SimContext.antMemory`. */
export interface AntMemory {
  /** Excavadora: aún no ha cavado, está bajo tierra (hasta pasar la casilla `col`) o ya salió. */
  burrow: 'ready' | 'under' | 'done';
  col: number;
  /** Ácida: segundos desde el último escupitajo. Ladrona: segundos robando. */
  acc: number;
  /** Ladrona: granos que lleva (se sueltan como migas si muere) y si ya huye hacia el nido. */
  carrying: number;
  fleeing: boolean;
  /** Reina: ticks vividos y tick de la última reescritura / puesta (se avanza de período en período, sin deriva). */
  ticks: number;
  lastRewrite: number;
  lastLay: number;
  rng: Rng | null;
}

/**
 * Comportamientos de hormiga por id (SYSTEMS_SPECIFICATION §6). El núcleo de movimiento es único: un comportamiento
 * solo añade ganchos al crearse (`onCreate`) y en cada tick antes de moverse (`update`). `obrera` no necesita ninguno
 * (deja rastro por dato: `leavesTrail`); `alada` y `puente` tampoco: son su capa y sus etiquetas.
 */
export interface AntBehavior {
  readonly id: (typeof KNOWN_BEHAVIORS)[number];
  onCreate?(ctx: SimContext, id: EntityId, def: AntDef): void;
  update?(ctx: SimContext, id: EntityId, def: AntDef, dt: number): void;
}

const memoryOf = (ctx: SimContext, id: EntityId): AntMemory => {
  let m = ctx.antMemory.get(id);
  if (!m) {
    m = { burrow: 'ready', col: 0, acc: Infinity, carrying: 0, fleeing: false, ticks: 0, lastRewrite: 0, lastLay: 0, rng: null };
    ctx.antMemory.set(id, m);
  }
  return m;
};

const num = (def: AntDef, key: string, fallback: number): number => {
  const v = def.params[key];
  return typeof v === 'number' ? v : fallback;
};

/** Cortadora: lleva una hoja de escudo. El daño `frontal` y el mordisco no le entran; `arc` y `area` sí. */
const cortadora: AntBehavior = {
  id: 'cortadora',
  onCreate(ctx, id) {
    ctx.world.add(id, 'shield', { directional: 'frontal', hp: 0 });
  },
};

/**
 * Excavadora: al llegar a su PRIMER obstáculo (sin morderlo) se entierra (capa `under`: nada la toca), avanza bajo él y sale en la
 * casilla siguiente. Después se comporta como una obrera (si vuelve a topar con algo, lo muerde).
 */
const excavadora: AntBehavior = {
  id: 'excavadora',
  update(ctx, id, _def, dt) {
    const pos = ctx.world.get(id, 'lanePos');
    const mover = ctx.world.get(id, 'mover');
    if (!pos || !mover) return;
    const m = memoryOf(ctx, id);
    const probe = pos.x - ctx.balance.lanes.contactOffset;
    if (m.burrow === 'ready' && pos.layer === 'ground') {
      // Se hunde justo antes del contacto (sin morder): mira dónde estaría tras este paso.
      const next = pos.x + mover.dir * mover.speed * mover.speedMul * dt;
      const blocker = blockerAt(ctx, pos.lane, next - ctx.balance.lanes.contactOffset);
      if (blocker === null) return;
      m.burrow = 'under';
      m.col = ctx.world.get(blocker, 'cell')?.col ?? Math.floor(probe);
      pos.layer = 'under';
      ctx.ants.request(id, ANT_STATES.walking);
      ctx.events.queue('ant/burrowed', { id });
    } else if (m.burrow === 'under' && probe < m.col) {
      m.burrow = 'done';
      pos.layer = 'ground';
      ctx.events.queue('ant/surfaced', { id });
    }
  },
};

/**
 * Ácida: se detiene a `range` casillas de la defensa más cercana por delante y la escupe cada `cooldown` s (proyectil
 * `acido`, que va hacia el granero). El ×3 contra `inflamable` está en el proyectil (`multipliersVsTags`).
 */
const acida: AntBehavior = {
  id: 'acida',
  update(ctx, id, def, dt) {
    const pos = ctx.world.get(id, 'lanePos');
    if (!pos || pos.layer !== 'ground' || ctx.status.blocksActions(ctx.world, id)) return;
    const range = num(def, 'range', 2);
    const cooldown = num(def, 'cooldown', 2);
    const m = memoryOf(ctx, id);
    let target: EntityId | null = null;
    for (let col = Math.min(ctx.grid.cols - 1, Math.floor(pos.x)); col >= 0 && col + 1 >= pos.x - range; col--) {
      const occ = ctx.grid.occupant({ row: pos.lane, col });
      if (occ === null || ctx.world.isPendingDestroy(occ) || (ctx.world.get(occ, 'health')?.hp ?? 0) <= 0) continue;
      target = occ;
      break;
    }
    if (target === null) {
      m.acc = Infinity; // el primer escupitajo es inmediato al llegar
      return;
    }
    // Se queda quieta mientras tenga defensa a tiro (el mismo `root` que renueva la miel).
    ctx.status.apply(ctx.world, id, { id: 'root', duration: 0.1 });
    m.acc = Math.min(m.acc + dt, cooldown);
    if (m.acc < cooldown) return;
    m.acc = 0;
    fireProjectile(ctx, typeof def.params.projectile === 'string' ? def.params.projectile : 'acido', { source: id, lane: pos.lane, x: pos.x - 0.4, dir: -1 });
  },
};

/**
 * Ladrona (`navigation: seek_target`): el BFS la lleva al molino más cercano; al topar con él se queda `stealTime` s
 * robando (`Wallet.take`), guarda el botín en su memoria y huye hacia el nido (ignora bloqueos al ir hacia atrás). Si
 * llega al nido se esfuma con el botín; si muere antes, el botín cae como migas (DeathSystem).
 */
const ladrona: AntBehavior = {
  id: 'ladrona',
  update(ctx, id, def, dt) {
    const pos = ctx.world.get(id, 'lanePos');
    const mover = ctx.world.get(id, 'mover');
    const ai = ctx.world.get(id, 'ai');
    if (!pos || !mover || !ai) return;
    const m = memoryOf(ctx, id);
    if (m.fleeing) {
      if (pos.x >= ctx.grid.cols) {
        ctx.events.queue('ant/escaped', { id, carrying: m.carrying });
        ctx.world.destroy(id);
      }
      return;
    }
    if (ai.state !== ANT_STATES.attacking) {
      m.acc = 0;
      return;
    }
    const blocker = blockerAt(ctx, pos.lane, pos.x - ctx.balance.lanes.contactOffset - 0.02);
    const target = typeof def.params.target === 'string' ? def.params.target : 'molino_viento';
    if (blocker === null || ctx.world.get(blocker, 'kind')?.defId !== target) return; // topó con otra cosa: espera
    m.acc += dt;
    if (m.acc < num(def, 'stealTime', 1.5)) return;
    m.carrying = ctx.wallet.take(num(def, 'steal', 25), 'theft');
    m.fleeing = true;
    mover.dir = 1;
    ctx.ants.request(id, ANT_STATES.walking);
    ctx.events.queue('ant/stole', { id, amount: m.carrying });
  },
};

/** Lo que ve el árbol de la Reina en cada tick. */
interface QueenCtx {
  sim: SimContext;
  id: EntityId;
  def: AntDef;
  m: AntMemory;
  /** Ticks por período, ya calculados con el paso fijo. */
  rewriteTicks: number;
  layTicks: number;
}

const queenTree: BtNode<QueenCtx> = selector<QueenCtx>(
  // RewriteTrails: cada `rewriteEvery` s [canon: 20] borra todos los rastros y escribe uno nuevo que cruza `crossLanes` carriles.
  sequence<QueenCtx>(
    condition((q) => q.m.ticks - q.m.lastRewrite >= q.rewriteTicks),
    action((q) => {
      q.m.lastRewrite += q.rewriteTicks;
      const { sim } = q;
      q.m.rng ??= sim.rng.fork(`queen:${q.id}`);
      const fromLane = q.m.rng.int(0, sim.grid.rows - 1);
      const trail = sim.trails.planCrossingPath(fromLane, Math.floor(num(q.def, 'crossLanes', 2)), q.m.rng, { intensity: sim.balance.pheromone.avalancheIntensity, kind: 'queen' });
      sim.trails.author(trail, 'replace');
      sim.events.queue('queen/rewroteTrails', { id: q.id, fromLane });
    }),
  ),
  // LayEggs: cada `layEvery` s [prov: 12] pone `layCount` obreras en su carril, justo detrás de ella.
  sequence<QueenCtx>(
    condition((q) => q.m.ticks - q.m.lastLay >= q.layTicks),
    action((q) => {
      q.m.lastLay += q.layTicks;
      const pos = q.sim.world.get(q.id, 'lanePos');
      if (!pos) return;
      const count = Math.floor(num(q.def, 'layCount', 2));
      const layAnt = typeof q.def.params.layAnt === 'string' ? q.def.params.layAnt : 'obrera';
      for (let i = 0; i < count; i++) createAnt(q.sim, layAnt, pos.lane, Math.min(q.sim.grid.cols, pos.x + 0.4 + 0.3 * i));
      q.sim.events.queue('queen/laidEggs', { id: q.id, lane: pos.lane, count });
    }),
  ),
  // Walk y Attack los resuelven el movimiento y el ataque comunes: no hace falta nodo propio.
  action<QueenCtx>(() => 'success'),
);

const queenCtx: QueenCtx = { sim: undefined as never, id: undefined as never, def: undefined as never, m: undefined as never, rewriteTicks: 0, layTicks: 0 };

/** Reina (jefa): `queenTree` decide cada tick qué hace además de caminar y morder. */
const reina: AntBehavior = {
  id: 'reina',
  update(ctx, id, def, dt) {
    const m = memoryOf(ctx, id);
    m.ticks += 1;
    queenCtx.sim = ctx;
    queenCtx.id = id;
    queenCtx.def = def;
    queenCtx.m = m;
    queenCtx.rewriteTicks = Math.max(1, Math.round(num(def, 'rewriteEvery', 20) / dt));
    queenCtx.layTicks = Math.max(1, Math.round(num(def, 'layEvery', 12) / dt));
    queenTree.tick(queenCtx, dt);
  },
};

export const BEHAVIORS: Readonly<Record<AntBehavior['id'], AntBehavior>> = {
  obrera: { id: 'obrera' },
  cortadora,
  alada: { id: 'alada' },
  excavadora,
  acida,
  puente: { id: 'puente' },
  ladrona,
  reina,
};
