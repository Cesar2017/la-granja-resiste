/**
 * Tomas automáticas de cámara (SYSTEMS_SPECIFICATION §16). Todo aquí es puro y sin Phaser, para probarlo en Node:
 * la cola de prioridades, la curva de cada toma y los límites de zoom y paneo. `CameraDirector` solo aplica el resultado.
 */

export type ShotKind = 'antEye' | 'victory';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Prioridad: victoria > ojo de hormiga (> plano > lateral, que son modos y no tomas). */
export const SHOT_PRIORITY: Readonly<Record<ShotKind, number>> = { antEye: 2, victory: 3 };

/** Ojo de hormiga: 2 s [canon, Q8]. */
export const ANT_EYE_SECONDS = 2;
const ANT_EYE_IN = 0.4;
const ANT_EYE_OUT = 0.5;
/** La foto de la victoria se compone en 2,5 s y se mantiene hasta que acaba la escena. */
export const VICTORY_SECONDS = 2.5;

export const ZOOM_MIN = 0.8;
export const ZOOM_MAX = 1.6;

/** Destino de cada toma cuando `k` = 1 (zoom y giro en radianes). Valores visuales provisionales. */
export const SHOT_TARGET: Readonly<Record<ShotKind, { zoom: number; rotation: number }>> = {
  antEye: { zoom: 1.3, rotation: 0 },
  victory: { zoom: 1.22, rotation: 0.035 },
};

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Envolvente de la toma (0 = vista normal, 1 = toma completa) tras `t` segundos. */
export function shotEnvelope(kind: ShotKind, t: number): number {
  if (kind === 'victory') return smooth(t / VICTORY_SECONDS);
  const rise = smooth(t / ANT_EYE_IN);
  const fall = 1 - smooth((t - (ANT_EYE_SECONDS - ANT_EYE_OUT)) / ANT_EYE_OUT);
  return Math.min(rise, fall);
}

/** ¿Debe reproducirse la toma con estos ajustes? Con «reducir movimiento de cámara» no hay ojo de hormiga ni foto en movimiento. */
export function shotAllowed(kind: ShotKind, opts: { reduceMotion: boolean; antEyeEnabled: boolean }): boolean {
  if (opts.reduceMotion) return false;
  return kind === 'antEye' ? opts.antEyeEnabled : true;
}

/** Intensidad de la sacudida tras el ajuste de accesibilidad (0 = sin sacudida). */
export function shakeIntensity(base: number, reduceMotion: boolean): number {
  return reduceMotion ? 0 : Math.max(0, base);
}

export interface ActiveShot {
  readonly kind: ShotKind;
  readonly focus: Point;
  elapsed: number;
}

/**
 * Una toma activa como mucho. Una petición entra solo si no hay toma o si su prioridad es mayor que la activa
 * (la victoria interrumpe el ojo de hormiga; no al revés). La cola nunca toca la entrada: es solo cámara.
 */
export class ShotQueue {
  private current: ActiveShot | null = null;

  get active(): ActiveShot | null {
    return this.current;
  }

  request(kind: ShotKind, focus: Point): boolean {
    const cur = this.current;
    if (cur && SHOT_PRIORITY[kind] <= SHOT_PRIORITY[cur.kind]) return false;
    this.current = { kind, focus, elapsed: 0 };
    return true;
  }

  /** Avanza `dt` segundos; el ojo de hormiga termina solo, la victoria se queda en su pose final. */
  update(dt: number): ActiveShot | null {
    const cur = this.current;
    if (!cur) return null;
    cur.elapsed += dt;
    if (cur.kind === 'antEye' && cur.elapsed >= ANT_EYE_SECONDS) this.current = null;
    return this.current;
  }

  cancel(): void {
    this.current = null;
  }
}

export interface View {
  readonly zoom: number;
  readonly centerX: number;
  readonly centerY: number;
}

export const clampZoom = (zoom: number): number => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));

/** Mantiene la vista dentro del mundo `width × height`; si la vista es mayor que el mundo (zoom < 1) se centra. */
export function clampView(view: View, world: { width: number; height: number }): View {
  const zoom = clampZoom(view.zoom);
  const halfW = world.width / zoom / 2;
  const halfH = world.height / zoom / 2;
  const axis = (c: number, half: number, size: number): number => (half * 2 >= size ? size / 2 : Math.min(size - half, Math.max(half, c)));
  return { zoom, centerX: axis(view.centerX, halfW, world.width), centerY: axis(view.centerY, halfH, world.height) };
}

/** Vista de una toma: mezcla la vista base con el destino según la envolvente `k`. */
export function shotView(
  kind: ShotKind,
  elapsed: number,
  base: View,
  focus: Point,
  world: { width: number; height: number },
): { view: View; rotation: number } {
  const k = shotEnvelope(kind, elapsed);
  const target = SHOT_TARGET[kind];
  const zoom = base.zoom + (target.zoom - base.zoom) * k;
  const view = clampView(
    { zoom, centerX: base.centerX + (focus.x - base.centerX) * k, centerY: base.centerY + (focus.y - base.centerY) * k },
    world,
  );
  return { view, rotation: target.rotation * k };
}
