/**
 * Tiempos de los últimos `capacity` fotogramas (ms): media, percentil 95 y FPS. Anillo de tamaño fijo: no crea objetos por
 * fotograma. `p95()` ordena una copia, así que conviene llamarlo de vez en cuando (no en cada frame).
 */
export class FrameStats {
  private readonly times: Float64Array;
  private count = 0;
  private next = 0;
  private readonly scratch: Float64Array;

  constructor(readonly capacity = 240) {
    this.times = new Float64Array(capacity);
    this.scratch = new Float64Array(capacity);
  }

  push(ms: number): void {
    this.times[this.next] = ms;
    this.next = (this.next + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
  }

  get samples(): number {
    return this.count;
  }

  avg(): number {
    if (this.count === 0) return 0;
    let sum = 0;
    for (let i = 0; i < this.count; i++) sum += this.times[i] ?? 0;
    return sum / this.count;
  }

  /** Percentil 95 (el 5 % de los fotogramas más lentos queda por encima). */
  p95(): number {
    if (this.count === 0) return 0;
    const view = this.scratch.subarray(0, this.count);
    view.set(this.times.subarray(0, this.count));
    view.sort();
    return view[Math.min(this.count - 1, Math.ceil(this.count * 0.95) - 1)] ?? 0;
  }

  fps(): number {
    const a = this.avg();
    return a > 0 ? 1000 / a : 0;
  }

  reset(): void {
    this.count = 0;
    this.next = 0;
  }
}
