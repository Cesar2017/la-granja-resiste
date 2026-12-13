import type { CellCoord } from '../../engine/grid/Grid';
import type { DefenseDef } from '../content/schemas/defenses';
import { knockback } from '../../engine/status';
import { CONTACT_PROBE_REACH } from './contact';
import type { EntityId } from '../../engine/world';
import { fireProjectile, projectileDef } from '../projectiles';
import type { SimContext } from '../session/SimContext';
import type { DefenseBehavior } from './behaviors';
import { numberParam, optionalNumber, stringList, stringParam } from './params';

/** Comportamientos activos del catálogo (Fase 5): disparan, ralentizan, atrapan, saltan o empujan. */

const isColony =
  (ctx: SimContext) =>
  (id: EntityId): boolean =>
    ctx.world.get(id, 'faction')?.side === 'colony' && ctx.world.get(id, 'lanePos')?.layer !== 'under' && !ctx.world.isPendingDestroy(id) && (ctx.world.get(id, 'health')?.hp ?? 0) > 0;

/** Cuenta atrás compartida: true cuando ya pasó `every` desde el último rearme. */
function ready(ctx: SimContext, id: EntityId, dt: number, every: number): boolean {
  const timer = ctx.world.get(id, 'timer');
  if (!timer) return false;
  if (timer.acc < every) timer.acc += dt;
  return timer.acc >= every;
}

function rearm(ctx: SimContext, id: EntityId): void {
  const timer = ctx.world.get(id, 'timer');
  if (timer) timer.acc = 0;
}

/** Defensa que dispara en cuanto hay presa: el temporizador nace ya cargado. */
const loaded: Pick<DefenseBehavior, 'onCreate'> = {
  onCreate({ world }, id, def) {
    world.add(id, 'timer', { acc: optionalNumber(def, 'cooldown', optionalNumber(def, 'pulse', 0)) });
  },
};

/**
 * Panal: dispara un proyectil teledirigido a la hormiga más cercana por delante en su carril (también aladas).
 * Con `airProjectile` (cactus) reparte: `projectile` a las terrestres y `airProjectile` a las aladas.
 */
export const laneShooter: DefenseBehavior = {
  ...loaded,
  update(ctx, id, def, dt) {
    const cell = ctx.world.get(id, 'cell');
    if (!cell || !ready(ctx, id, dt, numberParam(def, 'cooldown'))) return;
    const colony = isColony(ctx);
    const airId = typeof def.params.airProjectile === 'string' ? def.params.airProjectile : null;
    let target = ctx.lanes.firstAhead(cell.row, cell.col + 0.5, 1, colony);
    let projectile = stringParam(def, 'projectile');
    if (airId !== null) {
      // Cactus: escupe al frente a la terrestre más cercana y hacia arriba a la alada más cercana (la que esté antes).
      const ground = ctx.lanes.firstAhead(cell.row, cell.col + 0.5, 1, colony, 'ground');
      const air = ctx.lanes.firstAhead(cell.row, cell.col + 0.5, 1, colony, 'air');
      const gx = ground === null ? Infinity : (ctx.world.get(ground, 'lanePos')?.x ?? Infinity);
      const ax = air === null ? Infinity : (ctx.world.get(air, 'lanePos')?.x ?? Infinity);
      target = ax < gx ? air : ground;
      if (ax < gx) projectile = airId;
    }
    if (target === null) return;
    const pdef = projectileDef(ctx, projectile);
    rearm(ctx, id);
    // `burst` > 1: ráfaga (frijol, disparo doble). Los proyectiles salen separados 0,4 casillas hacia atrás, así no se solapan.
    const burst = Math.max(1, Math.floor(optionalNumber(def, 'burst', 1)));
    for (let i = 0; i < burst; i++) fireProjectile(ctx, pdef.id, { source: id, lane: cell.row, x: cell.col + 0.5 - 0.4 * i, target });
  },
};

/** Catapulta: lanza una parábola a la hormiga terrestre más cercana más allá de `minRange`. Pasa por encima de los muros. */
export const catapult: DefenseBehavior = {
  ...loaded,
  update(ctx, id, def, dt) {
    const cell = ctx.world.get(id, 'cell');
    if (!cell || !ready(ctx, id, dt, numberParam(def, 'cooldown'))) return;
    const from = cell.col + 0.5;
    let best: EntityId | null = null;
    let bestX = Infinity;
    for (const t of ctx.lanes.inRange(cell.row, from + optionalNumber(def, 'minRange', 1), ctx.grid.cols + 1, isColony(ctx), 'ground')) {
      const x = ctx.world.get(t, 'lanePos')?.x ?? Infinity;
      if (x < bestX) {
        bestX = x;
        best = t;
      }
    }
    if (best === null) return;
    const pdef = projectileDef(ctx, stringParam(def, 'projectile'));
    // Posición prevista: la hormiga avanza hacia el granero mientras vuela la calabaza (x = bestX − v·t, con t = (bestX − toX)/vp).
    const mover = ctx.world.get(best, 'mover');
    const walk = (mover?.speed ?? 0) * (mover?.speedMul ?? 1);
    const toX = Math.max(from, (bestX * pdef.speed + from * walk) / (pdef.speed + walk));
    rearm(ctx, id);
    fireProjectile(ctx, pdef.id, { source: id, lane: cell.row, x: from, toX });
  },
};

/** Aspersor: cada `pulse` ralentiza a las hormigas terrestres del área 3×3 y borra su feromona. */
export const aura: DefenseBehavior = {
  ...loaded,
  update(ctx, id, def, dt) {
    const cell = ctx.world.get(id, 'cell');
    const pulse = numberParam(def, 'pulse');
    if (!cell || !ready(ctx, id, dt, pulse)) return;
    rearm(ctx, id);
    const slow = numberParam(def, 'slow');
    for (const t of ctx.lanes.inArea(cell.row, cell.col + 0.5, 1, isColony(ctx), 'ground')) {
      if (ctx.status.apply(ctx.world, t, { id: 'slow', duration: pulse * 1.5, value: 1 - slow }) === 'applied') {
        ctx.events.queue('status/applied', { target: t, status: 'slow' });
      }
    }
    if (def.params.erasePheromone === true) {
      const cells: CellCoord[] = [];
      for (let r = cell.row - 1; r <= cell.row + 1; r++) {
        for (let c = cell.col - 1; c <= cell.col + 1; c++) if (ctx.grid.inBounds({ row: r, col: c })) cells.push({ row: r, col: c });
      }
      ctx.field.erase(cells, 'sprinkler');
    }
  },
};

/** Trampa: inmoviliza (`root`) a la primera hormiga terrestre que pisa su casilla; la consumible se retira al usarse. */
export const trap: DefenseBehavior = {
  onCreate({ world }, id) {
    world.add(id, 'trapped', { ids: [] });
  },
  update(ctx, id, def) {
    const cell = ctx.world.get(id, 'cell');
    const trapped = ctx.world.get(id, 'trapped');
    if (!cell || !trapped) return;
    const ignores = stringList(def, 'ignoresTags');
    const colony = isColony(ctx);
    if (def.params.holdUntilRescue === true) {
      holdTrap(ctx, def, trapped, cell);
      return;
    }
    const victim = ctx.lanes.inRange(
      cell.row,
      cell.col,
      cell.col + 1,
      (t) => {
        if (!colony(t) || trapped.ids.includes(t)) return false;
        const tags = ctx.world.get(t, 'tags');
        return !(tags && ignores.some((g) => tags.set.has(g)));
      },
      'ground',
    )[0];
    if (victim === undefined) return;
    trapped.ids.push(victim);
    if (ctx.status.apply(ctx.world, victim, { id: 'root', duration: numberParam(def, 'duration') }) === 'applied') {
      ctx.events.queue('status/applied', { target: victim, status: 'root' });
    }
    if (def.params.consumable === true) ctx.defenses.remove({ row: cell.row, col: cell.col });
  },
};

/** Gato: salta sobre la presa a su alcance, con prioridad por etiquetas (las aladas primero). */
export const pouncer: DefenseBehavior = {
  ...loaded,
  update(ctx, id, def, dt) {
    const cell = ctx.world.get(id, 'cell');
    if (!cell || !ready(ctx, id, dt, numberParam(def, 'cooldown'))) return;
    const from = cell.col + 0.5;
    const priority = stringList(def, 'priorityTags');
    let best: EntityId | null = null;
    let bestScore = Infinity;
    for (const t of ctx.lanes.inRange(cell.row, from, from + optionalNumber(def, 'range', 3), isColony(ctx))) {
      const tags = ctx.world.get(t, 'tags');
      const preferred = tags !== undefined && priority.some((g) => tags.set.has(g));
      const score = (preferred ? 0 : 100) + (ctx.world.get(t, 'lanePos')?.x ?? 0);
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    if (best === null) return;
    rearm(ctx, id);
    ctx.damage.enqueue({ source: id, target: best, amount: numberParam(def, 'damage'), type: 'physical', delivery: 'melee', canHitAir: def.params.canHitAir === true, canHitUnder: false });
    // `digest`: la presa tarda en digerirse; mientras dura la recarga la vista enseña a la planta comiendo (carnívora).
    ctx.events.queue('defense/acted', {
      id,
      action: 'attack',
      seconds: 1,
      ...(def.params.digest === true ? { then: { action: 'digest', seconds: Math.max(0, numberParam(def, 'cooldown') - 1) } } : {}),
    });
  },
};

/** Ventilador: cada `every` segundos empuja hacia el nido a todas las hormigas del carril (las aladas, el doble). */
export const pusher: DefenseBehavior = {
  onCreate({ world }, id) {
    world.add(id, 'timer', { acc: 0 });
  },
  update(ctx, id, def, dt) {
    const cell = ctx.world.get(id, 'cell');
    if (!cell || !ready(ctx, id, dt, numberParam(def, 'every'))) return;
    rearm(ctx, id);
    const push = numberParam(def, 'push');
    const airMul = optionalNumber(def, 'airPushMul', 1);
    const colony = isColony(ctx);
    for (const t of ctx.lanes.inRange(cell.row, cell.col + 0.5, ctx.grid.cols + 1, (e) => colony(e) && ctx.world.get(e, 'tags')?.set.has('jefe') !== true)) {
      const air = ctx.world.get(t, 'lanePos')?.layer === 'air';
      knockback(ctx.world, t, push * (air ? airMul : 1), ctx.grid.cols);
    }
  },
};

/** Cada tick la miel renueva el `root` de la presa; basta una duración corta. */
const ROOT_REFRESH = 0.5;

/**
 * Trampa de miel (`holdUntilRescue`): pega a la primera hormiga terrestre que la pisa y la mantiene inmóvil hasta que otra
 * hormiga llega a su casilla: entonces la suelta y la trampa se consume. Si la presa muere, la trampa queda libre.
 */
function holdTrap(ctx: SimContext, def: DefenseDef, trapped: { ids: number[] }, cell: CellCoord): void {
  const colony = isColony(ctx);
  const first = trapped.ids[0] as EntityId | undefined;
  if (first !== undefined && !colony(first)) trapped.ids.length = 0;
  const held = trapped.ids[0] as EntityId | undefined;
  const inCell = ctx.lanes.inRange(cell.row, cell.col, cell.col + 1 - 1e-6, colony, 'ground');
  if (held === undefined) {
    const victim = inCell[0];
    if (victim === undefined) return;
    trapped.ids.push(victim);
    if (ctx.status.apply(ctx.world, victim, { id: 'root', duration: ROOT_REFRESH }) === 'applied') ctx.events.queue('status/applied', { target: victim, status: 'root' });
    return;
  }
  if (inCell.some((t) => t !== held)) {
    const status = ctx.world.get(held, 'status');
    if (status) status.list = status.list.filter((s) => s.id !== 'root');
    ctx.defenses.remove({ row: cell.row, col: cell.col });
    return;
  }
  ctx.status.apply(ctx.world, held, { id: 'root', duration: numberParam(def, 'duration') });
}

/**
 * Espantapájaros: las hormigas con alguna de las etiquetas `onlyTags` (las obreras) que llegan a morderlo se asustan y
 * retroceden `distance` casillas. La recarga es por hormiga: el estado `scared` hace de marca durante `cooldown` s.
 */
export const scarer: DefenseBehavior = {
  update(ctx, id, def) {
    const cell = ctx.world.get(id, 'cell');
    if (!cell) return;
    const only = stringList(def, 'onlyTags');
    const cooldown = numberParam(def, 'cooldown');
    const distance = numberParam(def, 'distance');
    const colony = isColony(ctx);
    const contact = cell.col + 1;
    const targets = ctx.lanes.inRange(
      cell.row,
      contact,
      contact + CONTACT_PROBE_REACH,
      (t) => {
        if (!colony(t)) return false;
        const tags = ctx.world.get(t, 'tags');
        const status = ctx.world.get(t, 'status');
        return tags !== undefined && only.some((g) => tags.set.has(g)) && !(status?.list.some((st) => st.id === 'scared') ?? false);
      },
      'ground',
    );
    for (const t of targets) {
      knockback(ctx.world, t, distance, ctx.grid.cols);
      ctx.status.apply(ctx.world, t, { id: 'scared', duration: cooldown });
      ctx.events.queue('status/applied', { target: t, status: 'scared' });
    }
  },
};

/**
 * Cactus: cada `cooldown` s, mientras alguna hormiga lo muerde, devuelve `damage` de púas a todas las que están en contacto.
 * Es el contrario de los muros pasivos: cuanto más lo muerden, más pierden.
 */
export const thorns: DefenseBehavior = {
  ...loaded,
  update(ctx, id, def, dt) {
    const cell = ctx.world.get(id, 'cell');
    if (!cell || !ready(ctx, id, dt, numberParam(def, 'cooldown'))) return;
    const contact = cell.col + 1;
    const victims = ctx.lanes.inRange(cell.row, contact, contact + CONTACT_PROBE_REACH, isColony(ctx), 'ground');
    if (victims.length === 0) return;
    rearm(ctx, id);
    for (const target of victims) {
      ctx.damage.enqueue({ source: id, target, amount: numberParam(def, 'damage'), type: 'physical', delivery: 'melee', canHitAir: false, canHitUnder: false });
    }
    ctx.events.queue('defense/acted', { id, action: 'thorns', seconds: 0.8 });
  },
};

/**
 * Plantas de un solo uso (tomate bomba, patata mina, diente de león). Fases: `arming` (`armTime` s, solo la mina) →
 * `armed` (espera presa: `trigger` «contact» = una hormiga muerde, «cell» = pisa la casilla) → `fusing` (`fuse` s) →
 * explota en `radius` casillas (`laneSpread` carriles a cada lado), aplica `damage`, un estado opcional y borra
 * feromona, y se retira. Es daño de `area`: ignora el escudo frontal.
 */
export const explode: DefenseBehavior = {
  onCreate({ world }, id, def) {
    world.add(id, 'fuse', { phase: optionalNumber(def, 'armTime', 0) > 0 ? 'arming' : 'armed', acc: 0 });
  },
  update(ctx, id, def, dt) {
    const cell = ctx.world.get(id, 'cell');
    const fuse = ctx.world.get(id, 'fuse');
    if (!cell || !fuse) return;
    if (fuse.phase === 'arming') {
      fuse.acc += dt;
      if (fuse.acc >= optionalNumber(def, 'armTime', 0)) {
        fuse.phase = 'armed';
        fuse.acc = 0;
        ctx.events.queue('defense/acted', { id, action: 'armed', seconds: 0 });
      }
      return;
    }
    if (fuse.phase === 'armed') {
      const colony = isColony(ctx);
      const near =
        def.params.trigger === 'cell'
          ? ctx.lanes.inRange(cell.row, cell.col, cell.col + 1, colony, 'ground')
          : ctx.lanes.inRange(cell.row, cell.col + 0.5, cell.col + 1 + CONTACT_PROBE_REACH, colony, 'ground');
      if (near.length === 0) return;
      fuse.phase = 'fusing';
      fuse.acc = 0;
      ctx.events.queue('defense/acted', { id, action: 'fuse', seconds: optionalNumber(def, 'fuse', 0.5) });
      return;
    }
    fuse.acc += dt;
    if (fuse.acc < optionalNumber(def, 'fuse', 0.5)) return;
    detonate(ctx, id, def, cell);
  },
};

function detonate(ctx: SimContext, id: EntityId, def: DefenseDef, cell: CellCoord): void {
  const radius = optionalNumber(def, 'radius', 1);
  const spread = Math.floor(optionalNumber(def, 'laneSpread', radius));
  const cx = cell.col + 0.5;
  const damage = optionalNumber(def, 'damage', 0);
  const colony = isColony(ctx);
  const status = typeof def.params.status === 'string' ? def.params.status : null;
  const statusValue = def.params.statusValue;
  for (let lane = cell.row - spread; lane <= cell.row + spread; lane++) {
    if (lane < 0 || lane >= ctx.grid.rows) continue;
    for (const target of ctx.lanes.inRange(lane, cx - radius, cx + radius, colony, 'ground')) {
      if (damage > 0) {
        ctx.damage.enqueue({ source: id, target, amount: damage, type: def.params.damageType === 'fire' ? 'fire' : 'blunt', delivery: 'area', canHitAir: false, canHitUnder: false });
      }
      if (status !== null) {
        const applied = ctx.status.apply(ctx.world, target, { id: status, duration: optionalNumber(def, 'statusDuration', 4), ...(typeof statusValue === 'number' ? { value: statusValue } : {}) });
        if (applied === 'applied') ctx.events.queue('status/applied', { target, status });
      }
    }
  }
  if (def.params.erasePheromone === true) {
    const cells: CellCoord[] = [];
    for (let r = cell.row - spread; r <= cell.row + spread; r++) {
      for (let c = Math.floor(cx - radius); c <= Math.floor(cx + radius); c++) if (ctx.grid.inBounds({ row: r, col: c })) cells.push({ row: r, col: c });
    }
    ctx.field.erase(cells, 'spores');
  }
  ctx.events.queue('defense/acted', { id, action: 'explode', seconds: 0.8, radius });
  ctx.defenses.remove({ row: cell.row, col: cell.col });
}
