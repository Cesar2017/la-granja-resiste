export type Targeting = 'none' | 'lane' | 'cell' | 'defense_then_cell';

/** Definición de un poder (SYSTEMS_SPECIFICATION §15). El esquema JSON vive en `game/content/schemas/abilities.ts`. */
export interface AbilityDef {
  readonly id: string;
  /** Espera entre usos (s). */
  readonly cooldown: number;
  /** Espera que queda al empezar la partida (s). */
  readonly initialCooldown: number;
  readonly targeting: Targeting;
  readonly effect: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** Un efecto con duración que sigue vivo tras lanzarse. */
export interface ActiveAbility<Ctx> {
  remaining: number;
  update?(dt: number, ctx: Ctx): void;
  end?(ctx: Ctx): void;
}

/** Efecto registrado por id. El núcleo no cambia al añadir poderes. */
export interface AbilityEffect<Ctx, Target> {
  readonly id: string;
  validate(target: Target | undefined, params: Readonly<Record<string, unknown>>, ctx: Ctx): boolean;
  apply(target: Target | undefined, params: Readonly<Record<string, unknown>>, ctx: Ctx): ActiveAbility<Ctx> | void;
}

export type CastResult = { readonly ok: true } | { readonly ok: false; readonly reason: 'unknown' | 'cooldown' | 'invalid_target' };

export interface AbilityState {
  readonly id: string;
  readonly cooldown: number;
  /** Segundos que faltan para poder usarlo (0 = listo). */
  readonly remaining: number;
  /** Segundos que le quedan al efecto activo (0 = sin efecto en curso). */
  readonly active: number;
}

/** Esperas, lanzamiento y efectos activos de los poderes. Independiente del juego: los efectos llegan registrados. */
export class AbilityRuntime<Ctx, Target> {
  private readonly defs = new Map<string, AbilityDef>();
  private readonly cooling = new Map<string, number>();
  private readonly activeList: Array<{ id: string; fx: ActiveAbility<Ctx> }> = [];

  constructor(
    defs: readonly AbilityDef[],
    private readonly effects: Readonly<Record<string, AbilityEffect<Ctx, Target>>>,
  ) {
    for (const d of defs) {
      this.defs.set(d.id, d);
      this.cooling.set(d.id, d.initialCooldown);
    }
  }

  /** Deja todos los poderes listos (pruebas y depuración). */
  makeReady(): void {
    for (const id of this.cooling.keys()) this.cooling.set(id, 0);
  }

  def(id: string): AbilityDef | undefined {
    return this.defs.get(id);
  }

  remaining(id: string): number {
    return this.cooling.get(id) ?? 0;
  }

  /** ¿Se puede lanzar ahora con ese objetivo? (para la interfaz; no cambia nada) */
  check(id: string, target: Target | undefined, ctx: Ctx): CastResult {
    const def = this.defs.get(id);
    const effect = def ? this.effects[def.effect] : undefined;
    if (!def || !effect) return { ok: false, reason: 'unknown' };
    if (this.remaining(id) > 0) return { ok: false, reason: 'cooldown' };
    if (!effect.validate(target, def.params, ctx)) return { ok: false, reason: 'invalid_target' };
    return { ok: true };
  }

  cast(id: string, target: Target | undefined, ctx: Ctx): CastResult {
    const result = this.check(id, target, ctx);
    if (!result.ok) return result;
    const def = this.defs.get(id);
    const effect = def ? this.effects[def.effect] : undefined;
    if (!def || !effect) return { ok: false, reason: 'unknown' };
    this.cooling.set(id, def.cooldown);
    const active = effect.apply(target, def.params, ctx);
    if (active) this.activeList.push({ id, fx: active });
    return { ok: true };
  }

  /** Avanza esperas y efectos activos; `onEnd` recibe el id de cada efecto que termina en este paso. */
  update(dt: number, ctx: Ctx, onEnd: (id: string) => void = () => {}): void {
    for (const [id, left] of this.cooling) if (left > 0) this.cooling.set(id, Math.max(0, left - dt));
    for (let i = this.activeList.length - 1; i >= 0; i--) {
      const a = this.activeList[i];
      if (!a) continue;
      a.fx.remaining -= dt;
      a.fx.update?.(dt, ctx);
      if (a.fx.remaining <= 0) {
        a.fx.end?.(ctx);
        this.activeList.splice(i, 1);
        onEnd(a.id);
      }
    }
  }

  snapshot(): AbilityState[] {
    const out: AbilityState[] = [];
    for (const def of this.defs.values()) {
      const active = this.activeList.filter((a) => a.id === def.id).reduce((m, a) => Math.max(m, a.fx.remaining), 0);
      out.push({ id: def.id, cooldown: def.cooldown, remaining: this.remaining(def.id), active });
    }
    return out;
  }
}
