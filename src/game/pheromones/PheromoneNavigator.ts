import type { CellCoord } from '../../engine/grid/Grid';
import type { PheromoneField, TrailDir } from './PheromoneField';

export interface NavigationParams {
  /** Intensidad mínima para seguir un rastro que no es recto. */
  readonly followThreshold: number;
  /** Multiplicador a favor de seguir recto (estabilidad; evita oscilar entre carriles). */
  readonly straightBias: number;
}

export interface NavigationDecision {
  readonly dir: TrailDir;
  /** Carril de destino (igual al actual si va recto). */
  readonly targetRow: number;
  /** Intensidad de la dirección elegida (para depuración). */
  readonly score: number;
}

const ROW_DELTA: Readonly<Record<TrailDir, number>> = { W: 0, NW: -1, SW: 1 };

/**
 * Decisión de navegación por feromona (SYSTEMS_SPECIFICATION §7.3). Se llama UNA vez al cruzar el centro de
 * una casilla. Pura: no deposita, no mueve ni usa RNG; el desempate entre dos rastros iguales lo decide el
 * llamador con `tieBreak` (por defecto, el de arriba) para que el RNG lo controle la simulación.
 */
export function decideNavigation(
  field: PheromoneField,
  cell: CellCoord,
  params: NavigationParams,
  isLaneOpen: (row: number) => boolean = () => true,
  tieBreak: () => boolean = () => true,
): NavigationDecision {
  const straight = field.get(cell, 'W') * params.straightBias;
  const upOpen = cell.row - 1 >= 0 && isLaneOpen(cell.row - 1);
  const downOpen = cell.row + 1 < field.rows && isLaneOpen(cell.row + 1);
  const up = upOpen ? field.get(cell, 'NW') : 0;
  const down = downOpen ? field.get(cell, 'SW') : 0;

  let best: TrailDir = 'W';
  let bestScore = straight;
  // Ante un empate con recto gana recto (estabilidad); entre arriba y abajo decide `tieBreak`.
  if (up > bestScore) {
    best = 'NW';
    bestScore = up;
  }
  if (down > bestScore) {
    best = 'SW';
    bestScore = down;
  } else if (down === bestScore && down > 0 && best === 'NW' && !tieBreak()) {
    best = 'SW';
  }
  // Un rastro lateral débil se ignora; recto siempre es válido.
  if (best !== 'W' && bestScore < params.followThreshold) {
    best = 'W';
    bestScore = straight;
  }
  return { dir: best, targetRow: cell.row + ROW_DELTA[best], score: bestScore };
}
