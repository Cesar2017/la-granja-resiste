/**
 * Selección de objetos antes del nivel: el jugador lleva como máximo `max` de los que el nivel ofrece (`pool`).
 * Funciones puras (sin Phaser) que usan la pantalla de selección, la escena de juego y los ajustes guardados.
 * El orden de la lista es el de las ranuras de la barra (teclas 1–N).
 */

/** Deja solo ids del nivel, sin repetir y respetando el orden elegido; recorta a `max`. */
export function sanitizeLoadout(pool: readonly string[], chosen: readonly string[] | undefined, max: number): string[] {
  const out: string[] = [];
  for (const id of chosen ?? []) {
    if (out.length >= max) break;
    if (pool.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Selección por defecto: los primeros `max` del nivel. */
export function defaultLoadout(pool: readonly string[], max: number): string[] {
  return pool.slice(0, max);
}

/** Selección final de la partida: la elegida si es válida y no está vacía; si no, la de por defecto. */
export function resolveLoadout(pool: readonly string[], chosen: readonly string[] | undefined, max: number | undefined): string[] {
  if (max === undefined || pool.length <= max) return [...pool];
  const clean = sanitizeLoadout(pool, chosen, max);
  return clean.length > 0 ? clean : defaultLoadout(pool, max);
}
