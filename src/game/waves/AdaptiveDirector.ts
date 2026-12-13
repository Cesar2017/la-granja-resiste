import type { Rng } from '../../engine/core/Rng';
import type { Balance } from '../content/schemas/balance';
import type { SimContext } from '../session/SimContext';

export type DirectorDecision =
  | { readonly at: number; readonly kind: 'easy'; readonly grains: number }
  | { readonly at: number; readonly kind: 'hard'; readonly recentDamage: number; readonly antsPast: number };

/**
 * Director adaptativo (GAME_DESIGN §8, SYSTEMS_SPECIFICATION §13). Cada `evalEvery` s mira cómo va el jugador:
 * - si va sobrado (granos de sobra, el granero intacto, ninguna hormiga cerca): la próxima oleada suma, como mucho,
 *   una Alada o una Ladrona;
 * - si va mal (el granero sufre o hay hormigas muy adentro): retrasa la próxima oleada.
 * **Nunca toca la vida ni las reglas**: solo el momento y la composición de las oleadas. Cada decisión queda anotada.
 */
export class AdaptiveDirector {
  readonly decisions: DirectorDecision[] = [];
  private acc = 0;
  private pendingDelay = 0;
  private totalDelay = 0;
  private pendingBonus = false;

  constructor(
    private readonly cfg: Balance['director'],
    private readonly rng: Rng,
  ) {}

  /** Segundos de retraso acumulados en total (para la depuración y las pruebas). */
  get delayedTotal(): number {
    return this.totalDelay;
  }

  update(dt: number, ctx: SimContext): void {
    this.acc += dt;
    if (this.acc < this.cfg.evalEvery) return;
    this.acc -= this.cfg.evalEvery;
    this.evaluate(ctx);
  }

  /** Retraso que debe esperar la oleada que va a empezar (y lo consume). */
  takeDelay(): number {
    const d = this.pendingDelay;
    this.pendingDelay = 0;
    return d;
  }

  /** Hormiga extra para la oleada que va a empezar, entre las que existen en el contenido (o null). */
  takeBonus(exists: (antId: string) => boolean): string | null {
    if (!this.pendingBonus) return null;
    this.pendingBonus = false;
    const options = this.cfg.easyBonus.antIds.filter(exists);
    return options.length > 0 ? this.rng.pick(options) : null;
  }

  private antsPast(ctx: SimContext, col: number): number {
    let n = 0;
    for (const id of ctx.world.query('ant', 'lanePos')) {
      if (!ctx.world.isPendingDestroy(id) && (ctx.world.get(id, 'lanePos')?.x ?? Infinity) < col) n++;
    }
    return n;
  }

  private evaluate(ctx: SimContext): void {
    const { easyIf, hardIf, hardDelay, recentWindow } = this.cfg;
    const damage = ctx.rules.recentDamage(recentWindow);
    const at = ctx.rules.time;
    const deep = this.antsPast(ctx, hardIf.antsPastCol.col);
    if (damage >= hardIf.granaryDamageRecent || deep >= hardIf.antsPastCol.count) {
      if (this.totalDelay < hardDelay.maxTotal && this.pendingDelay === 0) {
        const add = Math.min(hardDelay.seconds, hardDelay.maxTotal - this.totalDelay);
        this.pendingDelay = add;
        this.totalDelay += add;
        this.pendingBonus = false;
        this.decisions.push({ at, kind: 'hard', recentDamage: damage, antsPast: deep });
      }
      return;
    }
    const shallow = this.antsPast(ctx, easyIf.maxAntsPastCol.col);
    if (!this.pendingBonus && ctx.wallet.grains >= easyIf.minGrains && damage <= easyIf.maxGranaryDamageRecent && shallow <= easyIf.maxAntsPastCol.count) {
      this.pendingBonus = true;
      this.decisions.push({ at, kind: 'easy', grains: ctx.wallet.grains });
    }
  }
}
