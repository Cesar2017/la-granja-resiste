import { GamepadTracker, type IInputAdapter, type PadSnapshot, type RawInput } from '../../engine/input';

/** Lo mínimo que usamos de `navigator` (así se puede simular en pruebas). */
export interface PadSource {
  getGamepads(): ReadonlyArray<{ readonly index: number; readonly connected: boolean; readonly mapping: string; readonly buttons: PadSnapshot['buttons']; readonly axes: PadSnapshot['axes'] } | null>;
}

export type PadStatus = 'connected' | 'disconnected' | 'unsupported';

/**
 * Mandos → `Pad:*` por sondeo (el Gamepad API no avisa de los cambios). Solo hace caso a mandos de mapeo estándar y lee el primero
 * conectado; al desconectarse suelta lo que tuviera pulsado.
 */
export class GamepadAdapter implements IInputAdapter {
  readonly kind = 'gamepad' as const;
  private sink: ((i: RawInput) => void) | null = null;
  private readonly tracker = new GamepadTracker();
  private active = -1;
  private warnedUnsupported = false;

  constructor(
    private readonly source: PadSource,
    /** Avisos para el jugador: mando conectado, desconectado o con un mapeo que no es el estándar. */
    private readonly onStatus: (s: PadStatus) => void = () => undefined,
  ) {}

  connect(sink: (i: RawInput) => void): void {
    this.sink = sink;
  }

  disconnect(): void {
    this.release(performance.now());
    this.sink = null;
  }

  poll(now: number): void {
    const all = this.source.getGamepads();
    const pad = all.find((p) => p?.connected && p.mapping === 'standard') ?? null;
    if (!pad) {
      if (this.active >= 0) {
        this.release(now);
        this.onStatus('disconnected');
      }
      // Un mando conectado pero con otro mapeo no se puede leer con seguridad: se avisa una vez.
      const other = all.some((p) => p?.connected);
      if (other && !this.warnedUnsupported) this.onStatus('unsupported');
      this.warnedUnsupported = other;
      return;
    }
    this.warnedUnsupported = false;
    if (pad.index !== this.active) {
      this.release(now);
      this.active = pad.index;
      this.onStatus('connected');
    }
    for (const c of this.tracker.update(pad, now / 1000)) this.emit(c.control, c.value, now);
  }

  private release(now: number): void {
    for (const c of this.tracker.releaseAll()) this.emit(c.control, c.value, now);
    this.active = -1;
  }

  private emit(control: string, value: number, time: number): void {
    this.sink?.({ device: 'gamepad', deviceId: `pad${this.active}`, control, value, time });
  }
}
