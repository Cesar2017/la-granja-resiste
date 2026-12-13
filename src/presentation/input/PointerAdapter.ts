import { GestureRecognizer, type GestureEvent, type IInputAdapter, type RawInput, type Vec2 } from '../../engine/input';

export interface PointerAdapterOptions {
  /** Convierte coordenadas de página (px CSS) a coordenadas del juego (1280×720). Lo da el ScaleManager de Phaser. */
  readonly toGame: (pageX: number, pageY: number) => Vec2;
  /** ¿Hay UI en este punto del juego? Un puntero que empieza sobre la UI no llega al tablero. */
  readonly isUiAt: (x: number, y: number) => boolean;
  /** Pinza de dos dedos: `scale` > 1 separa los dedos (acercar); `dx`/`dy` es el desplazamiento del punto medio en px del juego. */
  readonly onPinch?: (p: { readonly scale: number; readonly dx: number; readonly dy: number }) => void;
}

const MOUSE_BUTTONS: Readonly<Record<number, string>> = { 0: 'Mouse:Left', 1: 'Mouse:Middle', 2: 'Mouse:Right' };

/**
 * Ratón, lápiz y táctil con Pointer Events sobre el lienzo.
 * - Ratón/lápiz: `Mouse:<botón>` (y `Mouse:Move`).
 * - Táctil: los punteros pasan por el GestureRecognizer y salen como `Gesture:Tap`, `Gesture:LongPress`, `Gesture:Drag`.
 */
export class PointerAdapter implements IInputAdapter {
  readonly kind = 'mouse' as const;
  private sink: ((i: RawInput) => void) | null = null;
  /** pointerId → ¿empezó sobre la UI? Se conserva hasta soltar, para marcar también el `up`. */
  private readonly uiCaptured = new Map<number, boolean>();
  private readonly gestures = new GestureRecognizer((g) => this.onGesture(g));

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly opts: PointerAdapterOptions,
  ) {}

  connect(sink: (i: RawInput) => void): void {
    this.sink = sink;
    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    this.canvas.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
  }

  disconnect(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    this.canvas.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    this.gestures.cancelAll();
    this.sink = null;
  }

  poll(now: number): void {
    this.gestures.update(now);
  }

  /** El clic derecho es CANCELAR: no debe abrir el menú del navegador sobre el juego. */
  private readonly onContextMenu = (e: Event): void => e.preventDefault();

  private readonly onDown = (e: PointerEvent): void => {
    const pos = this.opts.toGame(e.pageX, e.pageY);
    this.uiCaptured.set(e.pointerId, this.opts.isUiAt(pos.x, pos.y));
    if (e.pointerType === 'touch') {
      this.gestures.feed({ id: e.pointerId, phase: 'down', x: pos.x, y: pos.y, time: performance.now() });
      return;
    }
    this.emit(MOUSE_BUTTONS[e.button] ?? `Mouse:Button${e.button}`, 1, e, pos, 'mouse');
  };

  private readonly onMove = (e: PointerEvent): void => {
    const pos = this.opts.toGame(e.pageX, e.pageY);
    if (e.pointerType === 'touch') {
      this.gestures.feed({ id: e.pointerId, phase: 'move', x: pos.x, y: pos.y, time: performance.now() });
      return;
    }
    this.emit('Mouse:Move', 0, e, pos, 'mouse');
  };

  private readonly onUp = (e: PointerEvent): void => {
    const pos = this.opts.toGame(e.pageX, e.pageY);
    if (e.pointerType === 'touch') {
      this.gestures.feed({ id: e.pointerId, phase: 'up', x: pos.x, y: pos.y, time: performance.now() });
    } else {
      this.emit(MOUSE_BUTTONS[e.button] ?? `Mouse:Button${e.button}`, 0, e, pos, 'mouse');
    }
    this.uiCaptured.delete(e.pointerId);
  };

  private readonly onCancel = (e: PointerEvent): void => {
    this.gestures.feed({ id: e.pointerId, phase: 'cancel', x: 0, y: 0, time: performance.now() });
    this.uiCaptured.delete(e.pointerId);
  };

  private emit(control: string, value: number, e: PointerEvent, pos: Vec2, device: 'mouse' | 'touch'): void {
    this.sink?.({
      device,
      deviceId: `pointer${e.pointerId}`,
      control,
      value,
      pos,
      pointerId: e.pointerId,
      uiCaptured: this.uiCaptured.get(e.pointerId) === true,
      time: performance.now(),
    });
  }

  private onGesture(g: GestureEvent): void {
    const captured = this.uiCaptured.get(g.id) === true;
    const base = { device: 'touch' as const, deviceId: `pointer${g.id}`, pos: { x: g.x, y: g.y }, pointerId: g.id, uiCaptured: captured };
    const press = (control: string): void => {
      this.sink?.({ ...base, control, value: 1, time: g.time });
      this.sink?.({ ...base, control, value: 0, time: g.time });
    };
    switch (g.kind) {
      case 'tap':
        press('Gesture:Tap');
        break;
      case 'longPress':
        press('Gesture:LongPress');
        break;
      case 'dragStart':
        this.sink?.({ ...base, pos: { x: g.startX, y: g.startY }, control: 'Gesture:Drag', value: 1, time: g.time });
        break;
      case 'dragEnd':
        this.sink?.({ ...base, control: 'Gesture:Drag', value: 0, time: g.time });
        break;
      case 'pinch':
        // Una pinza que empezó sobre la UI (un botón) no mueve la cámara.
        if (![...this.uiCaptured.values()].some(Boolean)) this.opts.onPinch?.({ scale: g.scale ?? 1, dx: g.dx ?? 0, dy: g.dy ?? 0 });
        break;
    }
  }
}
