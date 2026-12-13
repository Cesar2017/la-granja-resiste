import type { ClockState } from '../../engine/core/GameClock';
import type { EventBus } from '../../engine/core/EventBus';
import type { Rng } from '../../engine/core/Rng';
import type { CommandQueue } from '../../engine/commands';
import type { ContentRegistry } from '../../engine/data/ContentRegistry';
import type { Grid } from '../../engine/grid/Grid';
import type { AbilityRuntime } from '../../engine/abilities';
import type { Wallet } from '../../engine/economy';
import type { DamageResolver } from '../../engine/combat';
import type { ProjectileSim } from '../../engine/projectiles';
import type { StatusEffects } from '../../engine/status';
import type { LaneSpace } from '../../engine/lanes';
import type { EntityId, World } from '../../engine/world';
import type { AntRuntime } from '../ants/AntRuntime';
import type { AntMemory } from '../ants/behaviors';
import type { DefenseService } from '../defenses/DefenseService';
import type { Balance } from '../content/schemas/balance';
import type { PheromoneField, TrailAuthor } from '../pheromones';
import type { AbilityTarget } from '../abilities/effects';
import type { GameRules } from '../rules/GameRules';
import type { WaveDirector } from '../waves/WaveDirector';
import type { GameCommand } from './commands';
import type { SimEvents } from './events';

/** Todo lo que ven los sistemas durante un tick (ARCHITECTURE §4). */
export interface SimContext {
  readonly world: World;
  readonly grid: Grid;
  readonly lanes: LaneSpace;
  readonly events: EventBus<SimEvents>;
  readonly rng: Rng;
  readonly clock: Readonly<ClockState>;
  readonly content: ContentRegistry;
  readonly balance: Readonly<Balance>;
  readonly commands: CommandQueue<GameCommand>;
  readonly field: PheromoneField;
  readonly trails: TrailAuthor;
  readonly ants: AntRuntime;
  readonly defenses: DefenseService;
  readonly damage: DamageResolver;
  readonly status: StatusEffects;
  readonly projectiles: ProjectileSim;
  readonly wallet: Wallet;
  readonly rules: GameRules;
  /** Director de oleadas del nivel (null en el modo libre sin nivel). */
  readonly waves: WaveDirector | null;
  readonly abilities: AbilityRuntime<SimContext, AbilityTarget>;
  /** Multiplicadores globales vivos (los pone un poder y los quita al acabar). */
  readonly mods: { producerMul: number };
  /** Memoria de las hormigas con comportamiento propio (excavadora, ácida), por entidad. */
  readonly antMemory: Map<EntityId, AntMemory>;
  /** Marcas de entorno activas (`wet` mientras llueve). */
  readonly flags: Set<string>;
  /** Marcas que un poder no puede quitar (la lluvia del escenario). */
  readonly permanentFlags: ReadonlySet<string>;
}

export interface SimSystem {
  readonly id: string;
  update(dt: number, ctx: SimContext): void;
}
