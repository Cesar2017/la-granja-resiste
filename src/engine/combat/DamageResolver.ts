import type { EntityId, World } from '../world';

export type DamageType = 'physical' | 'peck' | 'sting' | 'blunt' | 'acid' | 'fire' | 'pure' | 'heal';
export type Delivery = 'frontal' | 'arc' | 'area' | 'melee' | 'global';

/** Un golpe pendiente (SYSTEMS_SPECIFICATION §8). Todo daño del juego pasa por un paquete; no hay atajos. */
export interface DamagePacket {
  readonly source: EntityId | 'ability' | 'env';
  readonly target: EntityId;
  /** Con `type: 'heal'` es la cantidad curada (positiva). */
  readonly amount: number;
  readonly type: DamageType;
  readonly delivery: Delivery;
  readonly canHitAir: boolean;
  readonly canHitUnder: boolean;
}

export type DamageOutcome = 'missing' | 'untouchable' | 'blocked' | 'damaged' | 'healed';

export interface DamageResult {
  readonly packet: DamagePacket;
  readonly outcome: DamageOutcome;
  /** Vida realmente restada (o curada). */
  readonly dealt: number;
  readonly killed: boolean;
}

/**
 * Resolución del daño en el orden fijo de la especificación:
 * 1 golpeable (capa) → 2 escudo frontal → 3 multiplicadores (vulnerabilidad, resistencia) →
 * 4 armadura plana (mínimo 1) → escudo HP → vida → 6 muerte si vida ≤ 0.
 * Puro respecto al motor: solo lee y escribe componentes de `World`.
 */
export class DamageResolver {
  private readonly queue: DamagePacket[] = [];
  private readonly results: DamageResult[] = [];

  enqueue(packet: DamagePacket): void {
    this.queue.push(packet);
  }

  get pending(): number {
    return this.queue.length;
  }

  /** Aplica todos los paquetes en orden de llegada y devuelve los resultados (la lista se reutiliza en cada llamada). */
  resolveAll(world: World): readonly DamageResult[] {
    this.results.length = 0;
    for (let i = 0; i < this.queue.length; i++) {
      const packet = this.queue[i];
      if (packet) this.results.push(resolveOne(world, packet));
    }
    this.queue.length = 0;
    return this.results;
  }
}

function resolveOne(world: World, packet: DamagePacket): DamageResult {
  const { target } = packet;
  const health = world.get(target, 'health');
  if (!health || world.isPendingDestroy(target) || health.hp <= 0) return { packet, outcome: 'missing', dealt: 0, killed: false };

  if (packet.type === 'heal') {
    const before = health.hp;
    health.hp = Math.min(health.max, health.hp + Math.max(0, packet.amount));
    return { packet, outcome: 'healed', dealt: health.hp - before, killed: false };
  }

  // 1. Golpeable por capa.
  const layer = world.get(target, 'lanePos')?.layer ?? 'ground';
  if ((layer === 'air' && !packet.canHitAir) || (layer === 'under' && !packet.canHitUnder)) {
    return { packet, outcome: 'untouchable', dealt: 0, killed: false };
  }

  // 2. Escudo direccional.
  const shield = world.get(target, 'shield');
  if (shield?.directional === 'frontal' && (packet.delivery === 'frontal' || packet.delivery === 'melee')) {
    return { packet, outcome: 'blocked', dealt: 0, killed: false };
  }

  // 3. Multiplicadores del defensor por tipo de daño (`vulnerability` > 1 lo agrava, `resist` < 1 lo reduce).
  // Los multiplicadores por etiqueta del objetivo (soldado ×2 contra muros) los aplica el atacante al crear el paquete.
  let amount = packet.amount;
  const armor = world.get(target, 'armor');
  if (armor) {
    const vulnerable = armor.vulnerability[packet.type];
    if (vulnerable !== undefined) amount *= vulnerable;
    const resist = armor.resist[packet.type];
    if (resist !== undefined) amount *= resist;
    // 4. Armadura plana: nunca baja de 1 si el golpe original hacía daño.
    if (packet.type !== 'pure' && amount > 0) amount = Math.max(1, amount - armor.flat);
  }

  // Escudo HP antes que la vida.
  let remaining = amount;
  if (shield && shield.hp > 0) {
    const absorbed = Math.min(shield.hp, remaining);
    shield.hp -= absorbed;
    remaining -= absorbed;
  }
  const dealt = Math.min(health.hp, remaining);
  health.hp -= dealt;
  return { packet, outcome: 'damaged', dealt, killed: health.hp <= 0 };
}
