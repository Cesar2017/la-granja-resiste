/**
 * Cartera de granos (SYSTEMS_SPECIFICATION §12). Nunca queda en negativo: `trySpend` rechaza lo que no alcanza y
 * `take` (robo) se limita a lo disponible. `onChange` avisa de cada cambio real (la sesión lo convierte en evento).
 */
export class Wallet {
  private amount: number;

  constructor(
    initial = 0,
    private readonly onChange: (grains: number, delta: number, reason: string) => void = () => {},
  ) {
    this.amount = Math.max(0, Math.floor(initial));
  }

  get grains(): number {
    return this.amount;
  }

  canAfford(n: number): boolean {
    return n <= this.amount;
  }

  /** Gasta `n` si alcanza; si no, no toca nada y devuelve false. */
  trySpend(n: number, reason: string): boolean {
    if (!Number.isFinite(n) || n < 0 || n > this.amount) return false;
    if (n === 0) return true;
    this.amount -= n;
    this.onChange(this.amount, -n, reason);
    return true;
  }

  add(n: number, reason: string): void {
    if (!Number.isFinite(n) || n <= 0) return;
    this.amount += n;
    this.onChange(this.amount, n, reason);
  }

  /** Quita hasta `n` (robo de la ladrona) y devuelve lo realmente quitado. */
  take(n: number, reason: string): number {
    const taken = Math.min(Math.max(0, n), this.amount);
    if (taken <= 0) return 0;
    this.amount -= taken;
    this.onChange(this.amount, -taken, reason);
    return taken;
  }
}
