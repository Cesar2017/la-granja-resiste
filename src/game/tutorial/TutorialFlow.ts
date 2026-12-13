import type { TutorialStep } from '../content/schemas/tutorial';

/**
 * Guía paso a paso (lógica pura, sin Phaser): avanza al colocar el objeto pedido o pasado un tiempo de partida. Recuerda lo que
 * ya se colocó, así que un paso cuyo objeto ya estaba puesto se cumple al instante.
 */
export class TutorialFlow {
  private index = 0;
  private elapsed = 0;
  private readonly placed = new Set<string>();
  private finished = false;

  constructor(private readonly steps: readonly TutorialStep[]) {
    this.settle();
  }

  get done(): boolean {
    return this.finished;
  }

  get step(): TutorialStep | null {
    return this.finished ? null : (this.steps[this.index] ?? null);
  }

  /** Número del paso actual (1…n) y total, para mostrar «2/5». */
  get position(): { n: number; total: number } {
    return { n: Math.min(this.index + 1, this.steps.length), total: this.steps.length };
  }

  placedDefense(defId: string): void {
    this.placed.add(defId);
    this.settle();
  }

  tick(dt: number): void {
    if (this.finished) return;
    this.elapsed += dt;
    this.settle();
  }

  skip(): void {
    this.finished = true;
  }

  private complete(step: TutorialStep): boolean {
    return step.until.type === 'placed' ? this.placed.has(step.until.defId) : this.elapsed >= step.until.seconds;
  }

  private settle(): void {
    while (!this.finished) {
      const step = this.steps[this.index];
      if (!step) {
        this.finished = true;
        return;
      }
      if (!this.complete(step)) return;
      this.index++;
      this.elapsed = 0;
    }
  }
}
