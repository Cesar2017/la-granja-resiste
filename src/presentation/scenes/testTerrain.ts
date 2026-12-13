import type { Grid } from '../../engine/grid/Grid';

/**
 * Terreno de prueba de la Fase 1 (piedra, charco, barro y surco repartidos por el tablero).
 * Se sustituye por el terreno de cada nivel (`levels/*.json`) en la Fase 7.
 */
export function applyTestTerrain(grid: Grid): void {
  const layout: ReadonlyArray<readonly [row: number, col: number, terrain: string]> = [
    [1, 3, 'piedra'],
    [3, 6, 'piedra'],
    [2, 2, 'charco'],
    [2, 3, 'charco'],
    [4, 5, 'barro'],
    [0, 7, 'surco'],
    [4, 1, 'surco'],
  ];
  for (const [row, col, terrain] of layout) grid.setTerrain({ row, col }, terrain);
}
