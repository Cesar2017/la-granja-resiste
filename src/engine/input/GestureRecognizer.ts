export interface PointerSample {
  readonly id: number;
  readonly phase: 'down' | 'move' | 'up' | 'cancel';
  readonly x: number;
  readonly y: number;
  /** ms */
  readonly time: number;
}

export type GestureKind = 'tap' | 'longPress' | 'dragStart' | 'dragEnd' | 'pinchStart' | 'pinch' | 'pinchEnd';

export interface GestureEvent {
  readonly kind: GestureKind;
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly startX: number;
  readonly startY: number;
  readonly time: number;
  /** Solo en `pinch`: distancia actual entre los dedos ÷ la anterior (>1 = se separan) y cuánto se movió el punto medio. */
  readonly scale?: number;
  readonly dx?: number;
  readonly dy?: number;
}

export interface GestureConfig {
  /** Un toque dura como mucho esto (ms). */
  readonly tapMaxMs: number;
  /** Movimiento máximo de un toque y mínimo para empezar un arrastre (px del juego). */
  readonly moveThreshold: number;
  readonly longPressMs: number;
}

export const DEFAULT_GESTURES: GestureConfig = { tapMaxMs: 250, moveThreshold: 8, longPressMs: 450 };

interface Track {
  readonly startX: number;
  readonly startY: number;
  readonly startTime: number;
  mode: 'pending' | 'dragging' | 'longPressed' | 'pinching';
  lastX: number;
  lastY: number;
}

/**
 * Convierte punteros táctiles en gestos: tap, longPress, dragStart y dragEnd.
 * Un arrastre que supera el umbral anula el tap de ese puntero (regla 3).
 * Dos dedos que empiezan a la vez (ninguno arrastrando) forman un pinch: `pinchStart`, `pinch` (zoom y paneo) y `pinchEnd`, y
 * anulan el tap de ambos. Un tercer dedo no hace nada. Pendiente: doble toque y swipe.
 */
export class GestureRecognizer {
  private readonly tracks = new Map<number, Track>();
  private pinching = false;
  private lastDistance = 0;
  private lastMid = { x: 0, y: 0 };

  constructor(
    private readonly onGesture: (g: GestureEvent) => void,
    private readonly cfg: GestureConfig = DEFAULT_GESTURES,
  ) {}

  feed(s: PointerSample): void {
    const t = this.tracks.get(s.id);
    switch (s.phase) {
      case 'down':
        this.tracks.set(s.id, { startX: s.x, startY: s.y, startTime: s.time, mode: 'pending', lastX: s.x, lastY: s.y });
        this.tryStartPinch(s);
        break;
      case 'move':
        if (t) {
          t.lastX = s.x;
          t.lastY = s.y;
        }
        if (t?.mode === 'pinching') {
          this.movePinch(s);
          break;
        }
        if (t?.mode === 'pending' && Math.hypot(s.x - t.startX, s.y - t.startY) > this.cfg.moveThreshold) {
          t.mode = 'dragging';
          this.emit('dragStart', s.id, t, s.x, s.y, s.time);
        }
        break;
      case 'up':
        if (!t) break;
        this.tracks.delete(s.id);
        if (t.mode === 'pinching') {
          this.endPinch(s);
          break;
        }
        if (t.mode === 'dragging') this.emit('dragEnd', s.id, t, s.x, s.y, s.time);
        else if (t.mode === 'pending' && s.time - t.startTime <= this.cfg.tapMaxMs) this.emit('tap', s.id, t, s.x, s.y, s.time);
        break;
      case 'cancel':
        this.tracks.delete(s.id);
        if (t?.mode === 'pinching') this.endPinch(s);
        break;
    }
  }

  /** Avanza el tiempo: dispara los toques largos. */
  update(now: number): void {
    for (const [id, t] of this.tracks) {
      if (t.mode === 'pending' && now - t.startTime >= this.cfg.longPressMs) {
        t.mode = 'longPressed';
        this.emit('longPress', id, t, t.startX, t.startY, now);
      }
    }
  }

  cancelAll(): void {
    this.tracks.clear();
    this.pinching = false;
  }

  /** Dos dedos recién puestos (los dos sin mover) empiezan un pinch. */
  private tryStartPinch(s: PointerSample): void {
    if (this.tracks.size !== 2) return;
    const both = [...this.tracks.values()];
    if (!both.every((t) => t.mode === 'pending')) return;
    for (const t of both) t.mode = 'pinching';
    const [a, b] = both;
    if (!a || !b) return;
    this.pinching = true;
    this.lastDistance = Math.max(1, Math.hypot(a.lastX - b.lastX, a.lastY - b.lastY));
    this.lastMid = { x: (a.lastX + b.lastX) / 2, y: (a.lastY + b.lastY) / 2 };
    this.onGesture({ kind: 'pinchStart', id: s.id, x: this.lastMid.x, y: this.lastMid.y, startX: this.lastMid.x, startY: this.lastMid.y, time: s.time });
  }

  private movePinch(s: PointerSample): void {
    if (!this.pinching) return;
    const [a, b] = [...this.tracks.values()].filter((t) => t.mode === 'pinching');
    if (!a || !b) return;
    const distance = Math.max(1, Math.hypot(a.lastX - b.lastX, a.lastY - b.lastY));
    const mid = { x: (a.lastX + b.lastX) / 2, y: (a.lastY + b.lastY) / 2 };
    this.onGesture({ kind: 'pinch', id: s.id, x: mid.x, y: mid.y, startX: this.lastMid.x, startY: this.lastMid.y, time: s.time, scale: distance / this.lastDistance, dx: mid.x - this.lastMid.x, dy: mid.y - this.lastMid.y });
    this.lastDistance = distance;
    this.lastMid = mid;
  }

  private endPinch(s: PointerSample): void {
    if (!this.pinching) return;
    this.pinching = false;
    this.onGesture({ kind: 'pinchEnd', id: s.id, x: s.x, y: s.y, startX: this.lastMid.x, startY: this.lastMid.y, time: s.time });
  }

  private emit(kind: GestureKind, id: number, t: Track, x: number, y: number, time: number): void {
    this.onGesture({ kind, id, x, y, startX: t.startX, startY: t.startY, time });
  }
}
