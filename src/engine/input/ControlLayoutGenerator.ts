export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LayoutButton extends Rect {
  readonly id: string;
}

export interface LayoutOptions {
  /** Zurdos: los botones van en el borde izquierdo en vez del derecho. */
  readonly leftHanded: boolean;
  /** Tamaño base del botón (px del juego); nunca baja de `MIN_TOUCH_SIZE`. */
  readonly size?: number;
  /** Margen con el borde de la pantalla y separación entre botones. */
  readonly margin?: number;
  readonly gap?: number;
}

/** Lado mínimo de un botón táctil (px del juego): ≈ un dedo. */
export const MIN_TOUCH_SIZE = 48;

/**
 * Coloca los botones táctiles del juego (zoom, cancelar…) en una columna pegada al borde de la mano dominante,
 * centrada en vertical. Es una función pura: sin Phaser ni lectura de ajustes. Todos caben en `viewport`.
 * Si no cabe la columna entera, los botones se encogen (sin bajar de MIN_TOUCH_SIZE) y, en último caso, se corta la lista.
 */
export function generateTouchLayout(viewport: { readonly width: number; readonly height: number }, ids: readonly string[], opts: LayoutOptions): LayoutButton[] {
  const margin = opts.margin ?? 12;
  const gap = opts.gap ?? 12;
  let size = Math.max(MIN_TOUCH_SIZE, opts.size ?? 64);
  const room = viewport.height - margin * 2;
  const fits = (n: number, s: number): boolean => n * s + (n - 1) * gap <= room;
  while (size > MIN_TOUCH_SIZE && !fits(ids.length, size)) size -= 2;
  let count = ids.length;
  while (count > 0 && !fits(count, size)) count--;
  if (count === 0) return [];
  const total = count * size + (count - 1) * gap;
  const x = opts.leftHanded ? margin : viewport.width - margin - size;
  const top = Math.round((viewport.height - total) / 2);
  return ids.slice(0, count).map((id, i) => ({ id, x, y: top + i * (size + gap), w: size, h: size }));
}
