export const TEXT_SCALES = ['normal', 'grande', 'muy_grande'] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

export const COLORBLIND_MODES = ['ninguno', 'protanopia', 'deuteranopia', 'tritanopia'] as const;
export type ColorblindMode = (typeof COLORBLIND_MODES)[number];

const TEXT_FACTOR: Readonly<Record<TextScale, number>> = { normal: 1, grande: 1.2, muy_grande: 1.4 };

/**
 * Matrices 4×5 (filas R, G, B, A; la 5.ª columna es el desplazamiento) que simulan cada daltonismo (Machado et al., severidad 1).
 * Se aplican a la pantalla para que la persona vea el juego con colores que distinga mejor. `ninguno` no tiene matriz.
 */
const MATRICES: Readonly<Record<Exclude<ColorblindMode, 'ninguno'>, readonly number[]>> = {
  protanopia: [0.567, 0.433, 0, 0, 0, 0.558, 0.442, 0, 0, 0, 0, 0.242, 0.758, 0, 0, 0, 0, 0, 1, 0],
  deuteranopia: [0.625, 0.375, 0, 0, 0, 0.7, 0.3, 0, 0, 0, 0, 0.3, 0.7, 0, 0, 0, 0, 0, 1, 0],
  tritanopia: [0.95, 0.05, 0, 0, 0, 0, 0.433, 0.567, 0, 0, 0, 0.475, 0.525, 0, 0, 0, 0, 0, 1, 0],
};

/** Factor por el que se multiplica el tamaño de letra. */
export function textScaleFactor(scale: TextScale): number {
  return TEXT_FACTOR[scale];
}

/** Matriz de color (20 números) del modo, o null si no hay que filtrar. */
export function colorMatrixFor(mode: ColorblindMode): readonly number[] | null {
  return mode === 'ninguno' ? null : MATRICES[mode];
}

/** Siguiente valor de una lista circular (para los botones de «cambiar»). */
export function nextOf<T>(list: readonly T[], current: T): T {
  const at = list.indexOf(current);
  return list[(at + 1) % list.length] ?? list[0] ?? current;
}

/** Multiplica un tamaño de letra CSS (`'24px'`, `24`) por el factor; conserva el formato. Lo que no entiende se devuelve igual. */
export function scaleFontSize(size: string | number | undefined, factor: number): string | number | undefined {
  if (factor === 1 || size === undefined) return size;
  if (typeof size === 'number') return Math.round(size * factor);
  const m = /^(\d+(?:\.\d+)?)px$/.exec(size);
  return m?.[1] === undefined ? size : `${Math.round(Number(m[1]) * factor)}px`;
}
