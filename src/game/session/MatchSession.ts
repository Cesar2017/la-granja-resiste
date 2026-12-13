import { CommandQueue } from '../../engine/commands';
import { EventBus } from '../../engine/core/EventBus';
import { GameClock } from '../../engine/core/GameClock';
import type { Logger } from '../../engine/core/Logger';
import type { Profiler } from '../../engine/perf';
import type { PlacementResult } from '../../engine/grid/PlacementRules';
import { Rng } from '../../engine/core/Rng';
import type { ContentRegistry } from '../../engine/data/ContentRegistry';
import { Grid } from '../../engine/grid/Grid';
import { LaneSpace } from '../../engine/lanes';
import { World, type EntityId } from '../../engine/world';
import { AntRuntime } from '../ants/AntRuntime';
import { DefenseService } from '../defenses/DefenseService';
import { CONTENT, DEFAULT_TERRAIN_ID } from '../content/loadContent';
import { PheromoneField, TrailAuthor } from '../pheromones';
import type { GameCommand } from './commands';
import type { SimEvents } from './events';
import { DamageResolver } from '../../engine/combat';
import type { LevelDef } from '../content/schemas/levels';
import type { ScenarioDef } from '../content/schemas/scenarios';
import { GameRules, type MatchResult } from '../rules/GameRules';
import { AdaptiveDirector } from '../waves/AdaptiveDirector';
import { WaveDirector, type SegmentKind, type WaveProgress } from '../waves/WaveDirector';
import { AbilityRuntime, type AbilityState, type CastResult } from '../../engine/abilities';
import { Wallet } from '../../engine/economy';
import { ABILITY_EFFECTS, type AbilityTarget } from '../abilities/effects';
import { ProjectileSim } from '../../engine/projectiles';
import { StatusEffects } from '../../engine/status';
import type { SimContext, SimSystem } from './SimContext';
import { stateHash } from './stateHash';
import {
  AbilitySystem,
  AiSystem,
  AttackSystem,
  CombatSystem,
  AntBehaviorSystem,
  CommandApplySystem,
  DeathSystem,
  RulesSystem,
  WaveSystem,
  DefenseSystem,
  EventFlushSystem,
  GranarySystem,
  LaneIndexSystem,
  MovementSystem,
  PheromoneSystem,
  PickupSystem,
  ProjectileSystem,
  StatusSystem,
  assertUnique,
} from './systems';

export interface MatchOptions {
  readonly content: ContentRegistry;
  readonly seed: number;
  readonly rows?: number;
  readonly cols?: number;
  readonly logger?: Logger;
  /** Granos iniciales (por defecto `balance.economy.startGrains`). */
  readonly startGrains?: number;
  /** Poderes listos desde el primer tick (pruebas y depuración). */
  readonly abilitiesReady?: boolean;
  /** Nivel que se juega: da el guion de oleadas y activa victoria y derrota. Sin nivel, modo libre. */
  readonly level?: LevelDef;
  /** Escenario: la lluvia fija la marca `wet` toda la partida. */
  readonly scenario?: ScenarioDef;
  /** Si se da, mide cuánto tarda cada sistema en cada tick (ms). No cambia la simulación. */
  readonly profiler?: Profiler;
}

/** Una hormiga tal como la ven las vistas: posición actual y del tick anterior para interpolar con `alpha`. */
export interface AntSnapshot {
  readonly id: EntityId;
  readonly typeId: string;
  readonly state: string;
  readonly lane: number;
  readonly x: number;
  readonly prevX: number;
  readonly laneVisual: number;
  readonly prevLaneVisual: number;
  /** Capa: `air` (alada), `ground` o `under` (excavadora enterrada). */
  readonly layer: 'ground' | 'air' | 'under';
  /** −1 hacia el granero; +1 huyendo hacia el nido (la ladrona con el botín). */
  readonly dir: -1 | 1;
}

/** Una defensa tal como la ven las vistas. */
export interface DefenseSnapshot {
  readonly id: EntityId;
  readonly defId: string;
  readonly row: number;
  readonly col: number;
  readonly hp: number;
  readonly maxHp: number;
}

/**
 * Ensambla los sistemas de una partida y los ejecuta en orden fijo (ARCHITECTURE §5). Fase 3: pipeline parcial
 * (comandos, índice de carriles, feromonas, IA, movimiento, granero, muerte y entrega de eventos).
 * Determinista: la misma semilla y los mismos comandos dan el mismo estado en cada tick.
 */
export class MatchSession {
  readonly ctx: SimContext;
  readonly clock: GameClock;
  readonly events: EventBus<SimEvents>;
  private readonly systems: readonly SimSystem[];
  private pausedFlag = false;
  private readonly profiler: Profiler | null;

  constructor(opts: MatchOptions) {
    this.profiler = opts.profiler ?? null;
    const rows = opts.rows ?? 5;
    const cols = opts.cols ?? 9;
    const balance = opts.content.get(CONTENT.balance);
    this.clock = new GameClock(balance.sim.tickRate, balance.sim.maxTicksPerFrame);
    this.events = new EventBus<SimEvents>(opts.logger);
    const world = new World();
    const field = new PheromoneField(rows, cols);
    const grid = new Grid(rows, cols, opts.content.get(CONTENT.terrain), DEFAULT_TERRAIN_ID);
    const rng = new Rng(opts.seed);
    const rules = new GameRules(opts.level !== undefined, opts.level?.granaryHealth ?? balance.rules.granaryHealth);
    const wallet = new Wallet(opts.startGrains ?? opts.level?.startGrains ?? balance.economy.startGrains, (grains, delta, reason) => this.events.queue('economy/changed', { grains, delta, reason }));
    this.ctx = {
      world,
      grid,
      lanes: new LaneSpace(rows),
      events: this.events,
      rng,
      clock: this.clock,
      content: opts.content,
      balance,
      commands: new CommandQueue<GameCommand>(),
      field,
      trails: new TrailAuthor(field),
      ants: new AntRuntime(world, this.events),
      defenses: new DefenseService(world, grid, opts.content, field, this.events, wallet),
      damage: new DamageResolver(),
      status: new StatusEffects(opts.content.get(CONTENT.statusEffects)),
      projectiles: new ProjectileSim(() => balance.pools.projectile),
      wallet,
      rules,
      waves: opts.level ? new WaveDirector(opts.level, rng.fork('waves'), new AdaptiveDirector(balance.director, rng.fork('director'))) : null,
      abilities: new AbilityRuntime(
        opts.content.get(CONTENT.abilities).map((a) => ({ id: a.id, cooldown: a.cooldown, initialCooldown: a.initialCooldown ?? a.cooldown / 2, targeting: a.targeting, effect: a.effect, params: a.params })),
        ABILITY_EFFECTS,
      ),
      mods: { producerMul: 1 },
      antMemory: new Map(),
      flags: new Set<string>(opts.scenario?.weather === 'lluvia' ? ['wet'] : []),
      permanentFlags: new Set<string>(opts.scenario?.weather === 'lluvia' ? ['wet'] : []),
    };
    this.systems = [
      new CommandApplySystem(),
      new LaneIndexSystem(),
      new PheromoneSystem(),
      new WaveSystem(),
      new AbilitySystem(),
      new StatusSystem(),
      new AiSystem(),
      new DefenseSystem(),
      new AntBehaviorSystem(),
      new MovementSystem(),
      new AttackSystem(),
      new ProjectileSystem(),
      new CombatSystem(),
      new GranarySystem(),
      new PickupSystem(),
      new DeathSystem(),
      new RulesSystem(),
      new EventFlushSystem(),
    ];
    if (opts.abilitiesReady) this.ctx.abilities.makeReady();
    assertUnique(this.systems);
  }

  get paused(): boolean {
    return this.pausedFlag;
  }

  get tick(): number {
    return this.clock.tick;
  }

  /** Encola un comando. `pause` y `resume` se aplican de inmediato (con el reloj parado no habría tick que los aplicara). */
  enqueue(cmd: GameCommand): void {
    if (cmd.type === 'pause') this.pausedFlag = true;
    else if (cmd.type === 'resume') this.pausedFlag = false;
    else this.ctx.commands.enqueue(cmd);
  }

  /** Avanza la simulación `realDeltaSec` de tiempo real; devuelve el `alpha` de interpolación (0 si está en pausa). */
  advance(realDeltaSec: number): number {
    if (this.pausedFlag || this.ctx.rules.finished) return 0;
    const { ticks, alpha } = this.clock.advance(realDeltaSec);
    for (let i = 0; i < ticks; i++) this.step();
    return alpha;
  }

  /** Un tick fijo completo. Público para las pruebas de simulación headless. */
  step(): void {
    if (this.ctx.rules.finished) return; // la partida terminó: la simulación se congela
    const dt = this.clock.fixedDt;
    const prof = this.profiler;
    if (prof) {
      const tick0 = prof.now();
      for (const system of this.systems) {
        const t0 = prof.now();
        system.update(dt, this.ctx);
        prof.record(system.id, prof.now() - t0);
      }
      prof.record('tick', prof.now() - tick0);
    } else {
      for (const system of this.systems) system.update(dt, this.ctx);
    }
    this.clock.step();
  }

  /** Solo lectura, para vistas y pruebas. */
  /** ¿Se puede colocar `defId` en `cell` ahora? (fantasma de colocación y motivo visible al fallar). */
  canPlace(defId: string, cell: { row: number; col: number }): PlacementResult {
    return this.ctx.defenses.canPlace(defId, cell);
  }

  /** La defensa de una casilla, o null. */
  defenseAt(cell: { row: number; col: number }): DefenseSnapshot | null {
    if (!this.ctx.grid.inBounds(cell)) return null;
    const id = this.ctx.grid.occupant(cell);
    if (id === null) return null;
    const kind = this.ctx.world.get(id, 'kind');
    if (kind?.kind !== 'defense') return null;
    const health = this.ctx.world.get(id, 'health');
    return { id, defId: kind.defId, row: cell.row, col: cell.col, hp: health?.hp ?? 0, maxHp: health?.max ?? 0 };
  }

  /** Resultado de la partida, o null si sigue en juego. */
  get result(): MatchResult | null {
    return this.ctx.rules.result;
  }

  /** Salud del granero. */
  get granary(): { readonly hp: number; readonly max: number } {
    return { hp: this.ctx.rules.hp, max: this.ctx.rules.max };
  }

  /** Avance del guion de oleadas (null sin nivel), para el medidor de la interfaz. */
  waveProgress(): WaveProgress | null {
    return this.ctx.waves?.progress() ?? null;
  }

  /** Tipo de cada segmento del guion (vacío sin nivel). */
  waveKinds(): SegmentKind[] {
    return this.ctx.waves?.kinds() ?? [];
  }

  /** Granos disponibles. */
  get grains(): number {
    return this.ctx.wallet.grains;
  }

  /** Estado de los poderes (espera restante y efecto activo) para la interfaz. */
  abilitySnapshot(): AbilityState[] {
    return this.ctx.abilities.snapshot();
  }

  /** ¿Se puede lanzar ahora el poder con ese objetivo? (la interfaz lo usa para resaltar y validar) */
  canCast(abilityId: string, target?: AbilityTarget): CastResult {
    return this.ctx.abilities.check(abilityId, target, this.ctx);
  }

  /** Defensas colocadas, en orden de creación. */
  defenseSnapshot(): DefenseSnapshot[] {
    const { world } = this.ctx;
    const out: DefenseSnapshot[] = [];
    for (const id of world.query('kind', 'cell', 'defense')) {
      const kind = world.get(id, 'kind');
      const cell = world.get(id, 'cell');
      if (!kind || !cell || world.isPendingDestroy(id)) continue;
      const health = world.get(id, 'health');
      out.push({ id, defId: kind.defId, row: cell.row, col: cell.col, hp: health?.hp ?? 0, maxHp: health?.max ?? 0 });
    }
    return out;
  }

  snapshot(): { tick: number; ants: AntSnapshot[] } {
    const { world, ants } = this.ctx;
    const out: AntSnapshot[] = [];
    for (const id of world.query('kind', 'lanePos', 'mover')) {
      const kind = world.get(id, 'kind');
      const pos = world.get(id, 'lanePos');
      const mover = world.get(id, 'mover');
      if (!kind || !pos || !mover || kind.kind !== 'ant' || world.isPendingDestroy(id)) continue;
      out.push({
        id,
        typeId: kind.defId,
        state: ants.stateOf(id) ?? 'unknown',
        lane: pos.lane,
        x: pos.x,
        prevX: mover.prevX,
        laneVisual: mover.laneVisual,
        prevLaneVisual: mover.prevLaneVisual,
        layer: pos.layer,
        dir: mover.dir,
      });
    }
    return { tick: this.clock.tick, ants: out };
  }

  /** Hash del estado completo (hormigas y campo de feromonas): igual en dos ejecuciones iguales. */
  hash(): string {
    return stateHash(this.ctx);
  }
}
