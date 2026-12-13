import { Pool } from '../world/Pool';
import type { EntityId } from '../world';

export type Trajectory = 'linear' | 'parabolic' | 'lane_homing';

/** Lo que la simulación necesita saber de un proyectil (el esquema JSON vive en `game/content/schemas/projectiles.ts`). */
export interface ProjectileShape {
  readonly id: string;
  readonly trajectory: Trajectory;
  /** Casillas por segundo. */
  readonly speed: number;
  readonly pierce: number;
  readonly maxLifetime: number;
  readonly arcHeight: number;
}

/** Estado vivo de un proyectil. Objetos reutilizados por el pool: nunca se crean en el bucle caliente. */
export interface ProjectileState {
  id: number;
  defId: string;
  trajectory: Trajectory;
  lane: number;
  x: number;
  prevX: number;
  prevLane: number;
  /** −1 hacia el granero, +1 hacia el nido. */
  dir: -1 | 1;
  speed: number;
  age: number;
  maxLifetime: number;
  pierceLeft: number;
  /** Parábola: origen, destino y fracción recorrida `u` ∈ [0,1] (la simulación solo conoce `u`). */
  fromX: number;
  toX: number;
  u: number;
  arcHeight: number;
  /** Teledirigido: objetivo actual. */
  target: EntityId | null;
  source: EntityId | null;
  hitIds: number[];
}

export interface ProjectileHooks {
  /** Primer objetivo golpeable entre `fromX` y `toX` (en el sentido del vuelo), excluyendo los ya golpeados. */
  hitBetween(p: ProjectileState, fromX: number, toX: number): EntityId | null;
  /** Posición actual de un objetivo, o null si ya no existe. */
  positionOf(id: EntityId): { lane: number; x: number } | null;
  /** Nuevo objetivo para un teledirigido que perdió el suyo (o null: desaparece). */
  retarget(p: ProjectileState): EntityId | null;
  /** Impacto: con objetivo (lineal/teledirigido) o `null` en tierra (parabólico: daño de área en `(lane, x)`). */
  impact(p: ProjectileState, target: EntityId | null): void;
  expire(p: ProjectileState): void;
}

export interface SpawnOptions {
  lane: number;
  x: number;
  dir: -1 | 1;
  target?: EntityId | null;
  source?: EntityId | null;
  /** Parabólico: casilla de aterrizaje (calculada al disparar, con la posición prevista del objetivo). */
  toX?: number;
}

/**
 * Proyectiles de la simulación (SYSTEMS_SPECIFICATION §10) con un pool por definición:
 * lineal (primer objetivo, con `pierce` sigue), parabólico (vuela sin colisionar, impacta al aterrizar: pasa
 * por encima de muros) y teledirigido por carril (`lane_homing`: sigue al objetivo; si muere, `retarget`).
 */
export class ProjectileSim {
  private readonly pools = new Map<string, Pool<ProjectileState>>();
  private readonly activeList: ProjectileState[] = [];
  private nextId = 1;

  constructor(private readonly poolSize: (defId: string) => number = () => 32) {}

  get active(): readonly ProjectileState[] {
    return this.activeList;
  }

  /** Objetos creados en total por todos los pools (estable = sin fugas). */
  get created(): number {
    let n = 0;
    for (const p of this.pools.values()) n += p.created;
    return n;
  }

  spawn(shape: ProjectileShape, o: SpawnOptions): ProjectileState {
    const p = this.pool(shape.id).acquire();
    p.id = this.nextId++;
    p.defId = shape.id;
    p.trajectory = shape.trajectory;
    p.lane = o.lane;
    p.prevLane = o.lane;
    p.x = o.x;
    p.prevX = o.x;
    p.dir = o.dir;
    p.speed = shape.speed;
    p.age = 0;
    p.maxLifetime = shape.maxLifetime;
    p.pierceLeft = shape.pierce;
    p.fromX = o.x;
    p.toX = o.toX ?? o.x;
    p.u = 0;
    p.arcHeight = shape.arcHeight;
    p.target = o.target ?? null;
    p.source = o.source ?? null;
    p.hitIds.length = 0;
    this.activeList.push(p);
    return p;
  }

  update(dt: number, hooks: ProjectileHooks): void {
    for (let i = this.activeList.length - 1; i >= 0; i--) {
      const p = this.activeList[i];
      if (!p) continue;
      p.prevX = p.x;
      p.prevLane = p.lane;
      p.age += dt;
      let done: boolean;
      if (p.trajectory === 'parabolic') done = this.stepParabolic(p, dt, hooks);
      else if (p.trajectory === 'lane_homing') done = this.stepHoming(p, dt, hooks);
      else done = this.stepLinear(p, dt, hooks);
      if (!done && p.age >= p.maxLifetime) {
        hooks.expire(p);
        done = true;
      }
      if (done) this.release(i, p);
    }
  }

  private stepLinear(p: ProjectileState, dt: number, hooks: ProjectileHooks): boolean {
    const toX = p.x + p.dir * p.speed * dt;
    // Con pierce se pueden golpear varios en un mismo paso: se repite hasta agotar el alcance.
    for (;;) {
      const t = hooks.hitBetween(p, p.x, toX);
      if (t === null) break;
      p.hitIds.push(t);
      hooks.impact(p, t);
      if (p.pierceLeft <= 0) {
        p.x = toX;
        return true;
      }
      p.pierceLeft -= 1;
    }
    p.x = toX;
    return p.x < -1 || p.x > 12; // fuera del tablero
  }

  private stepParabolic(p: ProjectileState, dt: number, hooks: ProjectileHooks): boolean {
    const dist = Math.abs(p.toX - p.fromX);
    p.u = dist < 1e-6 ? 1 : Math.min(1, p.u + (p.speed * dt) / dist);
    p.x = p.fromX + (p.toX - p.fromX) * p.u;
    if (p.u < 1) return false;
    hooks.impact(p, null);
    return true;
  }

  private stepHoming(p: ProjectileState, dt: number, hooks: ProjectileHooks): boolean {
    let pos = p.target === null ? null : hooks.positionOf(p.target);
    if (pos === null) {
      p.target = hooks.retarget(p);
      pos = p.target === null ? null : hooks.positionOf(p.target);
      if (pos === null) {
        hooks.expire(p);
        return true;
      }
    }
    p.lane = pos.lane;
    const dx = pos.x - p.x;
    const step = p.speed * dt;
    if (Math.abs(dx) <= step) {
      p.x = pos.x;
      if (p.target !== null) hooks.impact(p, p.target);
      return true;
    }
    p.dir = dx > 0 ? 1 : -1;
    p.x += p.dir * step;
    return false;
  }

  private release(index: number, p: ProjectileState): void {
    const last = this.activeList.pop();
    if (last && last !== p) this.activeList[index] = last; // el orden no importa: el último ocupa el hueco
    this.pool(p.defId).release(p);
  }

  private pool(defId: string): Pool<ProjectileState> {
    let pool = this.pools.get(defId);
    if (!pool) {
      pool = new Pool<ProjectileState>(makeState, undefined, this.poolSize(defId));
      this.pools.set(defId, pool);
    }
    return pool;
  }
}

function makeState(): ProjectileState {
  return {
    id: 0, defId: '', trajectory: 'linear', lane: 0, x: 0, prevX: 0, prevLane: 0, dir: 1, speed: 0, age: 0, maxLifetime: 0,
    pierceLeft: 0, fromX: 0, toX: 0, u: 0, arcHeight: 0, target: null, source: null, hitIds: [],
  };
}
