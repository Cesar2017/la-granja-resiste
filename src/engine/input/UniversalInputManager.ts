import type { ActionDispatcher } from './ActionDispatcher';
import type { ActionMapper } from './ActionMapper';
import type { InputConflictResolver } from './InputConflictResolver';
import type { InputContextStack } from './InputContextStack';
import type { ActionEvent, DeviceKind, IInputAdapter, RawInput } from './types';

/**
 * Fachada del sistema de entrada. Recibe RawInput de los adaptadores, y una vez por frame (`pump`)
 * lo convierte en acciones, resuelve conflictos y las entrega a los manejadores del contexto.
 */
export class UniversalInputManager {
  private readonly queue: RawInput[] = [];
  private readonly adapters: IInputAdapter[] = [];
  private readonly deviceListeners = new Set<(d: DeviceKind) => void>();
  private device: DeviceKind = 'mouse';
  private lastTime = 0;

  constructor(
    private readonly mapper: ActionMapper,
    private readonly resolver: InputConflictResolver,
    private readonly dispatcher: ActionDispatcher,
    private readonly stack: InputContextStack,
  ) {
    // Regla 5: al apilar un contexto modal, lo que estaba mantenido pasa a `canceled` (nada de teclas "pegadas").
    stack.onChange((c) => {
      if (c.type === 'push' && c.def?.modal) this.deliver(this.mapper.cancelAll(this.lastTime));
    });
  }

  get activeDevice(): DeviceKind {
    return this.device;
  }

  onDeviceChanged(fn: (d: DeviceKind) => void): () => void {
    this.deviceListeners.add(fn);
    return () => this.deviceListeners.delete(fn);
  }

  attach(adapter: IInputAdapter): void {
    this.adapters.push(adapter);
    adapter.connect((raw) => this.queue.push(raw));
  }

  detachAll(): void {
    for (const a of this.adapters) a.disconnect();
    this.adapters.length = 0;
  }

  /** Una vez por frame de render, con `performance.now()`. */
  pump(now: number): void {
    this.lastTime = now;
    for (const a of this.adapters) a.poll?.(now);

    const batch = this.queue.splice(0);
    for (const raw of batch) this.noteDevice(raw.device);
    const events = this.mapper.map(batch);
    events.push(...this.mapper.heldEvents(now));
    this.deliver(events);
  }

  /** Pérdida de foco o cambio de pestaña (regla 6): cancela todo y limpia el estado. */
  cancelAll(now: number = this.lastTime): void {
    this.queue.length = 0;
    this.deliver(this.mapper.reset(now));
  }

  private deliver(events: readonly ActionEvent[]): void {
    for (const e of this.resolver.resolve(events)) this.dispatcher.dispatch(e);
  }

  private noteDevice(d: DeviceKind): void {
    if (d === 'virtual' || d === this.device) return;
    this.device = d;
    for (const fn of [...this.deviceListeners]) fn(d);
  }
}
