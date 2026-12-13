export interface ClockState {
  readonly fixedDt: number;
  readonly time: number;
  readonly tick: number;
  readonly timeScale: number;
}

export interface ClockAdvance {
  /** Ticks fijos que hay que ejecutar en este frame. */
  readonly ticks: number;
  /** Fracción [0,1) del siguiente tick ya transcurrida; sirve para interpolar la vista. */
  readonly alpha: number;
}

const EPS = 1e-9;

/**
 * Reloj de paso fijo con acumulador.
 * Uso: `const {ticks} = clock.advance(realDt); for (i<ticks) { sim.update(clock.fixedDt); clock.step(); }`
 * time y tick solo cambian en step(), así el estado por tick es idéntico a cualquier FPS de render.
 */
export class GameClock implements ClockState {
  static readonly MAX_REAL_DT = 0.25;

  readonly fixedDt: number;
  readonly maxTicksPerFrame: number;
  timeScale = 1;
  time = 0;
  tick = 0;
  private accumulator = 0;

  constructor(tickRate = 60, maxTicksPerFrame = 5) {
    this.fixedDt = 1 / tickRate;
    this.maxTicksPerFrame = maxTicksPerFrame;
  }

  advance(realDt: number): ClockAdvance {
    const dt = Math.min(Math.max(realDt, 0), GameClock.MAX_REAL_DT) * this.timeScale;
    this.accumulator += dt;
    let ticks = Math.floor(this.accumulator / this.fixedDt + EPS);
    if (ticks > this.maxTicksPerFrame) {
      // Anti espiral de la muerte: se descarta el tiempo que no cabe.
      ticks = this.maxTicksPerFrame;
      this.accumulator = ticks * this.fixedDt;
    }
    this.accumulator -= ticks * this.fixedDt;
    if (this.accumulator < 0) this.accumulator = 0;
    return { ticks, alpha: Math.min(this.accumulator / this.fixedDt, 1 - EPS) };
  }

  /** Marca un tick ejecutado. */
  step(): void {
    this.tick += 1;
    this.time = this.tick * this.fixedDt;
  }

  reset(): void {
    this.time = 0;
    this.tick = 0;
    this.accumulator = 0;
  }
}
