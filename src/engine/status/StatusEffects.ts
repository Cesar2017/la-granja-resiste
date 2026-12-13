import type { EntityId, World } from '../world';

export type Stacking = 'refresh' | 'extend' | 'stack_intensity' | 'independent' | 'max';

/** Definición de un estado (SYSTEMS_SPECIFICATION §11). El esquema JSON vive en `game/content/schemas/statusEffects.ts`. */
export interface StatusDef {
  readonly id: string;
  readonly stacking: Stacking;
  readonly maxStacks?: number | undefined;
  readonly tickEvery?: number | undefined;
  /** `speedMul` por defecto del estado (la aplicación puede traer el suyo en `value`). */
  readonly modifiers?: { readonly speedMul?: number | undefined } | undefined;
  readonly dot?: { readonly amount: number; readonly type: string } | undefined;
  /** stun, freeze: no se mueve ni ataca. (root solo anula el movimiento con `speedMul: 0`.) */
  readonly blocksActions?: boolean | undefined;
}

export interface StatusApplication {
  readonly id: string;
  readonly duration: number;
  /** `speedMul` de esta aplicación (0,5 = va a la mitad). Sin valor se usa el del estado. */
  readonly value?: number | undefined;
}

export type ApplyOutcome = 'applied' | 'immune' | 'unknown' | 'no_target';

/**
 * Estados temporales sobre entidades con el componente `status`. Reglas de acumulación:
 * `max` (slow: gana el más fuerte, no se suman), `refresh` (stun), `stack_intensity` (veneno),
 * `extend` e `independent`. Puro: solo lee y escribe componentes.
 */
export class StatusEffects {
  private readonly defs = new Map<string, StatusDef>();

  constructor(defs: readonly StatusDef[]) {
    for (const d of defs) this.defs.set(d.id, d);
  }

  def(id: string): StatusDef | undefined {
    return this.defs.get(id);
  }

  apply(world: World, target: EntityId, app: StatusApplication): ApplyOutcome {
    const def = this.defs.get(app.id);
    if (!def) return 'unknown';
    const status = world.get(target, 'status');
    if (!status) return 'no_target';
    if (status.immune.has(app.id)) return 'immune';
    const value = app.value ?? def.modifiers?.speedMul ?? 1;
    const same = status.list.find((s) => s.id === app.id);
    switch (def.stacking) {
      case 'refresh':
        if (same) {
          same.remaining = app.duration;
          same.value = value;
          return 'applied';
        }
        break;
      case 'extend':
        if (same) {
          same.remaining += app.duration;
          return 'applied';
        }
        break;
      case 'stack_intensity':
        if (same) {
          same.stacks = Math.min(def.maxStacks ?? 1, same.stacks + 1);
          same.remaining = app.duration;
          return 'applied';
        }
        break;
      case 'max': {
        // Una instancia por valor: cada una caduca por su cuenta y manda la más fuerte mientras viva.
        const equal = status.list.find((s) => s.id === app.id && s.value === value);
        if (equal) {
          equal.remaining = Math.max(equal.remaining, app.duration);
          return 'applied';
        }
        break;
      }
      case 'independent':
        break;
    }
    status.list.push({ id: app.id, remaining: app.duration, stacks: 1, value, acc: 0 });
    return 'applied';
  }

  /** ¿Tiene un estado que impide actuar (stun, freeze)? */
  blocksActions(world: World, id: EntityId): boolean {
    const status = world.get(id, 'status');
    if (!status) return false;
    for (const s of status.list) if (this.defs.get(s.id)?.blocksActions) return true;
    return false;
  }

  /** Multiplicador de velocidad resultante de los estados activos. */
  speedMul(world: World, id: EntityId): number {
    const status = world.get(id, 'status');
    if (!status || status.list.length === 0) return 1;
    let product = 1;
    const strongestMax = new Map<string, number>();
    for (const s of status.list) {
      const def = this.defs.get(s.id);
      if (!def) continue;
      if (def.blocksActions) return 0;
      if (def.stacking === 'max') {
        strongestMax.set(s.id, Math.min(strongestMax.get(s.id) ?? 1, s.value));
      } else if (def.modifiers?.speedMul !== undefined || s.value !== 1) {
        product *= Math.pow(s.value, s.stacks);
      }
    }
    for (const v of strongestMax.values()) product *= v;
    return product;
  }

  /** Avanza los estados: daño periódico (`onDot`), caducidad y `mover.speedMul`. */
  update(world: World, dt: number, onDot: (target: EntityId, amount: number, type: string) => void): void {
    for (const id of world.query('status')) {
      const status = world.get(id, 'status');
      if (!status || world.isPendingDestroy(id)) continue;
      const list = status.list;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        if (!s) continue;
        const def = this.defs.get(s.id);
        if (def?.dot && def.tickEvery) {
          s.acc += dt;
          while (s.acc >= def.tickEvery) {
            s.acc -= def.tickEvery;
            onDot(id, def.dot.amount * s.stacks, def.dot.type);
          }
        }
        s.remaining -= dt;
      }
      for (let i = list.length - 1; i >= 0; i--) if ((list[i]?.remaining ?? 0) <= 0) list.splice(i, 1);
      const mover = world.get(id, 'mover');
      if (mover) mover.speedMul = this.speedMul(world, id);
    }
  }
}

/** Empujón instantáneo (no es una duración): mueve `dx` casillas en x, sin salir de `[0, maxX]`. */
export function knockback(world: World, id: EntityId, dx: number, maxX: number): void {
  const pos = world.get(id, 'lanePos');
  if (!pos) return;
  pos.x = Math.min(maxX, Math.max(0, pos.x + dx));
  const mover = world.get(id, 'mover');
  if (mover) mover.prevX = pos.x;
}
