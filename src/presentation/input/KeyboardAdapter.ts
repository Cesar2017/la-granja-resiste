import type { IInputAdapter, RawInput } from '../../engine/input';

/**
 * Teclado → `Key:<KeyboardEvent.code>` (independiente de la distribución). Usa el DOM y no las teclas de una escena de Phaser:
 * así sigue funcionando con la escena de juego en pausa. Ignora la repetición del SO.
 */
export class KeyboardAdapter implements IInputAdapter {
  readonly kind = 'keyboard' as const;
  private sink: ((i: RawInput) => void) | null = null;

  constructor(
    private readonly target: Window,
    /** Controles asignados: se evita su acción por defecto (F1 abre la ayuda del navegador). */
    private readonly captured: ReadonlySet<string>,
  ) {}

  connect(sink: (i: RawInput) => void): void {
    this.sink = sink;
    this.target.addEventListener('keydown', this.onDown);
    this.target.addEventListener('keyup', this.onUp);
  }

  disconnect(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.sink = null;
  }

  private readonly onDown = (e: KeyboardEvent): void => {
    const control = `Key:${e.code}`;
    if (this.captured.has(control) && !e.ctrlKey && !e.metaKey) e.preventDefault();
    if (e.repeat) return;
    this.emit(control, 1);
  };

  private readonly onUp = (e: KeyboardEvent): void => this.emit(`Key:${e.code}`, 0);

  private emit(control: string, value: number): void {
    this.sink?.({ device: 'keyboard', deviceId: 'keyboard', control, value, time: performance.now() });
  }
}
