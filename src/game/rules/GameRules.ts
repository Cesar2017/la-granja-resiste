export type Outcome = 'won' | 'lost';

/** Resultado de una partida terminada (lo muestra la pantalla de resultados, Fase 7 tarea 2). */
export interface MatchResult {
  readonly outcome: Outcome;
  /** Segundos de simulación jugados. */
  readonly time: number;
  readonly granaryHp: number;
  readonly granaryMax: number;
  /** 0 si se perdió; ★ ganar, ★★ granero por encima del 50 %, ★★★ granero intacto. */
  readonly stars: 0 | 1 | 2 | 3;
  readonly antsDefeated: number;
  readonly crumbsCollected: number;
}

export interface MatchStats {
  antsDefeated: number;
  crumbsCollected: number;
}

/**
 * Estado de las reglas de la partida: salud del granero (GAME_DESIGN §10: 100 puntos [prov], cada hormiga que
 * entra resta su `granaryDamage`), tiempo jugado, contadores y resultado. Sin nivel (`enabled = false`) el
 * granero se lleva la cuenta pero no hay victoria ni derrota: es el modo libre de pruebas y depuración.
 */
export class GameRules {
  hp: number;
  time = 0;
  result: MatchResult | null = null;
  readonly stats: MatchStats = { antsDefeated: 0, crumbsCollected: 0 };
  private readonly damageLog: Array<{ at: number; amount: number }> = [];

  constructor(
    readonly enabled: boolean,
    readonly max: number,
  ) {
    this.hp = max;
  }

  get finished(): boolean {
    return this.result !== null;
  }

  damageGranary(amount: number): void {
    if (amount <= 0) return;
    this.hp = Math.max(0, this.hp - amount);
    this.damageLog.push({ at: this.time, amount });
  }

  /** Daño recibido por el granero en los últimos `window` segundos (lo mira el director adaptativo). */
  recentDamage(window: number): number {
    let sum = 0;
    for (let i = this.damageLog.length - 1; i >= 0; i--) {
      const e = this.damageLog[i];
      if (!e || e.at < this.time - window) break;
      sum += e.amount;
    }
    return sum;
  }

  finish(outcome: Outcome): MatchResult {
    const stars: 0 | 1 | 2 | 3 = outcome === 'lost' ? 0 : this.hp >= this.max ? 3 : this.hp > this.max / 2 ? 2 : 1;
    this.result = {
      outcome,
      time: this.time,
      granaryHp: this.hp,
      granaryMax: this.max,
      stars,
      antsDefeated: this.stats.antsDefeated,
      crumbsCollected: this.stats.crumbsCollected,
    };
    return this.result;
  }
}
