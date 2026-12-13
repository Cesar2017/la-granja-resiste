export interface FxBudgetOptions {
  /** Si el p95 del frame supera esto (ms), se reducen los efectos. */
  readonly degradeAboveMs: number;
  /** Si baja de esto (ms), se recuperan (histéresis: evita parpadeo entre niveles). */
  readonly recoverBelowMs: number;
  /** Segundos que debe mantenerse la situación antes de cambiar de nivel. */
  readonly holdSeconds: number;
}

/** SYSTEMS_SPECIFICATION §24: «se reduce automáticamente si el frame time > 20 ms». */
export const DEFAULT_FX_BUDGET: FxBudgetOptions = { degradeAboveMs: 20, recoverBelowMs: 15, holdSeconds: 1 };

const SCALES = [1, 0.6, 0.3, 0.1] as const;

/**
 * Presupuesto adaptativo de efectos visuales: según el p95 del tiempo de frame baja o sube de nivel (100 %, 60 %, 30 %, 10 %)
 * y `limit(base)` da el tope de efectos simultáneos. Puro: lo alimenta la escena con `update(p95, dtSeconds)`.
 */
export class FxBudget {
  private level = 0;
  private held = 0;

  constructor(private readonly opts: FxBudgetOptions = DEFAULT_FX_BUDGET) {}

  get scale(): number {
    return SCALES[this.level] ?? 1;
  }

  update(p95Ms: number, dtSeconds: number): void {
    const wantsLess = p95Ms > this.opts.degradeAboveMs && this.level < SCALES.length - 1;
    const wantsMore = p95Ms < this.opts.recoverBelowMs && this.level > 0;
    if (!wantsLess && !wantsMore) {
      this.held = 0;
      return;
    }
    this.held += dtSeconds;
    if (this.held < this.opts.holdSeconds) return;
    this.held = 0;
    this.level += wantsLess ? 1 : -1;
  }

  /** Tope de efectos para una base dada (al menos 1 si la base es positiva). */
  limit(base: number): number {
    return base <= 0 ? 0 : Math.max(1, Math.floor(base * this.scale));
  }
}
