import { StateMachine, type StateDef } from '../../engine/ai';
import type { EventBus } from '../../engine/core/EventBus';
import type { EntityId, World } from '../../engine/world';
import type { SimEvents } from '../session/events';

/** Estados comunes de la hormiga (ARCHITECTURE §8.5). Cada fase añade los suyos (Attacking, Stuck, Stunned…). */
export const ANT_STATES = {
  emerging: 'emerging',
  walking: 'walking',
  changingLane: 'changingLane',
  /** Detenida delante de una defensa que bloquea (sin daño hasta la Fase 5). */
  attacking: 'attacking',
  reachedGranary: 'reachedGranary',
} as const;

interface AntCtx {
  readonly id: EntityId;
}

const STATES: Readonly<Record<string, StateDef<AntCtx>>> = {
  // Sale y empieza a caminar en el mismo tick (la animación de salida llegará con el clip de `Emerging`).
  [ANT_STATES.emerging]: { update: () => ANT_STATES.walking },
  [ANT_STATES.walking]: {},
  [ANT_STATES.changingLane]: {},
  [ANT_STATES.attacking]: {},
  // Prioridad alta: nada la saca de este estado.
  [ANT_STATES.reachedGranary]: { priority: 9 },
};

/**
 * Máquinas de estados de las hormigas vivas. Es la fuente de verdad del estado; el componente `ai.state`
 * es un espejo para que otros sistemas y las vistas lo lean. Recorre en orden de creación (determinista).
 */
export class AntRuntime {
  private readonly machines = new Map<EntityId, StateMachine<AntCtx>>();

  constructor(
    private readonly world: World,
    private readonly events: EventBus<SimEvents>,
  ) {}

  get count(): number {
    return this.machines.size;
  }

  register(id: EntityId): void {
    const ctx: AntCtx = { id };
    const fsm = new StateMachine(STATES, ANT_STATES.emerging, ctx);
    fsm.onChange((_from, to) => {
      const ai = this.world.get(id, 'ai');
      if (ai) ai.state = to;
      this.events.queue('ant/stateChanged', { id, state: to });
    });
    this.machines.set(id, fsm);
    this.world.add(id, 'ai', { state: fsm.state });
  }

  stateOf(id: EntityId): string | null {
    return this.machines.get(id)?.state ?? null;
  }

  /** Petición externa de cambio de estado (respeta prioridades). */
  request(id: EntityId, state: string): boolean {
    return this.machines.get(id)?.request(state) ?? false;
  }

  /** Avanza las máquinas y retira las de entidades que ya no existen. */
  update(dt: number): void {
    for (const [id, fsm] of this.machines) {
      if (!this.world.isAlive(id)) {
        this.machines.delete(id);
        continue;
      }
      fsm.update(dt);
    }
  }

  clear(): void {
    this.machines.clear();
  }
}
