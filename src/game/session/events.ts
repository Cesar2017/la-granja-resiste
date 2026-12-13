import type { EntityId } from '../../engine/world';
import type { CellCoord } from '../../engine/grid/Grid';
import type { MatchResult } from '../rules/GameRules';
import type { PlacementFailure } from '../../engine/grid/PlacementRules';

/** Eventos de simulación → presentación (ARCHITECTURE §6). Se encolan durante el tick y se emiten al final. */
export type SimEvents = {
  'ant/spawned': { id: EntityId; typeId: string; lane: number; x: number };
  'ant/stateChanged': { id: EntityId; state: string };
  'ant/laneChanging': { id: EntityId; from: number; to: number };
  'ant/reachedGranary': { id: EntityId; damage: number };
  /** La entidad ya no existe (llegó al granero, murió…). Las vistas la quitan. */
  'ant/removed': { id: EntityId };
  'defense/placed': { id: EntityId; defId: string; cell: CellCoord };
  /** La defensa ya no existe (retirada por el jugador o destruida). */
  'defense/removed': { id: EntityId; defId: string; cell: CellCoord };
  /** Un productor completó un ciclo (la economía de la Fase 6 lo convierte en granos). */
  'defense/produced': { id: EntityId; amount: number };
  'placement/rejected': { defId: string; cell: CellCoord; reason: PlacementFailure };
  /** Resultado de un golpe resuelto (la vista lo usa para destellos y cifras). */
  'damage/dealt': { target: EntityId; amount: number; type: string; blocked: boolean };
  /** Una defensa cayó por daño (no por retirada del jugador: esa solo emite `defense/removed`). */
  /** Una defensa hace algo visible (muerde, pincha, enciende la mecha, explota…). `then` encadena un segundo estado (p. ej. digerir). */
  'ant/stole': { id: EntityId; amount: number };
  'ant/escaped': { id: EntityId; carrying: number };
  'queen/rewroteTrails': { id: EntityId; fromLane: number };
  'queen/laidEggs': { id: EntityId; lane: number; count: number };
  'ant/burrowed': { id: EntityId };
  'ant/surfaced': { id: EntityId };
  'defense/acted': { id: EntityId; action: string; seconds: number; then?: { action: string; seconds: number }; /** Radio en casillas de la explosión (solo `explode`), para dibujar el efecto a su tamaño. */ radius?: number };
  'defense/destroyed': { id: EntityId; defId: string; cell: CellCoord };
  /** Una hormiga murió por daño (en el granero no: esa emite `ant/reachedGranary`). */
  'ant/died': { id: EntityId; typeId: string; lane: number; x: number };
  /** Una hormiga derrotada soltó una miga recogible (su valor lo da la economía, Fase 6). */
  'crumb/dropped': { id: EntityId; lane: number; x: number; value: number };
  'crumb/expired': { id: EntityId };
  'projectile/spawned': { id: number; defId: string; lane: number; x: number; /** Defensa que lo disparó (si la hay). */ source?: EntityId };
  /** Impacto (o aterrizaje de una parábola); `target` es null cuando cae al suelo. */
  'projectile/hit': { id: number; defId: string; lane: number; x: number; target: EntityId | null; aoe: boolean };
  'projectile/expired': { id: number; defId: string };
  'status/applied': { target: EntityId; status: string };
  /** Saldo de granos tras un cambio (`reason`: producer, crumb, place:<id>…). */
  'economy/changed': { grains: number; delta: number; reason: string };
  'crumb/collected': { id: EntityId; value: number };
  'ability/cast': { abilityId: string };
  'ability/rejected': { abilityId: string; reason: 'unknown' | 'cooldown' | 'invalid_target' };
  'ability/ended': { abilityId: string };
  'ability/laneSwept': { lane: number };
  'defense/moved': { from: CellCoord; to: CellCoord; defId: string };
  'wave/started': { index: number; kind: 'wave' | 'mid' | 'final' | 'boss'; count: number };
  /** Aviso de avalancha [canon: 5 s antes]: `cells` es el rastro ya pintado (la vista lo resalta en rojo). */
  'wave/warning': { kind: 'mid' | 'final'; lane: number; seconds: number; cells: readonly CellCoord[] };
  'wave/calm': { duration: number; index: number };
  'wave/scriptFinished': { time: number };
  'director/delayed': { seconds: number };
  'game/won': { result: MatchResult };
  'game/lost': { result: MatchResult };
  'granary/damaged': { amount: number; hp: number; max: number };
  'pheromone/changed': { cells: readonly CellCoord[] };
};
