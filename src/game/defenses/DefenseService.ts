import { checkPlacement, type PlacementResult } from '../../engine/grid/PlacementRules';
import type { CellCoord, Grid } from '../../engine/grid/Grid';
import type { ContentRegistry } from '../../engine/data/ContentRegistry';
import type { EventBus } from '../../engine/core/EventBus';
import type { EntityId, World } from '../../engine/world';
import { CONTENT } from '../content/loadContent';
import type { DefenseDef } from '../content/schemas/defenses';
import type { PheromoneField } from '../pheromones';
import type { SimEvents } from '../session/events';
import type { Wallet } from '../../engine/economy';
import { behaviorOf } from './behaviors';

/**
 * Único lugar que coloca y retira defensas: valida las reglas, ocupa la casilla (`Grid.setOccupant`), crea la
 * entidad y avisa. Los comandos llegan por la cola y se vuelven a validar aquí, al aplicarse en el tick
 * (el estado pudo cambiar desde que el jugador los pulsó).
 */
/** Tipos de daño que la armadura porcentual reduce (`pure` la ignora y `heal` no es daño). */
const ARMORED_TYPES = ['physical', 'peck', 'sting', 'blunt', 'acid', 'fire'] as const;

export class DefenseService {
  constructor(
    private readonly world: World,
    private readonly grid: Grid,
    private readonly content: ContentRegistry,
    private readonly field: PheromoneField,
    private readonly events: EventBus<SimEvents>,
    private readonly wallet: Wallet,
  ) {}

  def(defId: string): DefenseDef {
    return this.content.getById(CONTENT.defenses, defId);
  }

  /** ¿Se puede colocar ahora? No modifica nada (la usan el fantasma de colocación y el propio `place`). */
  canPlace(defId: string, cell: CellCoord): PlacementResult {
    const def = this.def(defId);
    const rules = this.rulesCheck(def, cell);
    if (!rules.ok) return rules;
    return this.wallet.canAfford(def.cost) ? rules : { ok: false, reason: 'no_funds' };
  }

  private rulesCheck(def: DefenseDef, cell: CellCoord): PlacementResult {
    return checkPlacement(this.grid, cell, { tags: def.tags, ...(def.placement.allowedTerrain ? { allowedTerrain: def.placement.allowedTerrain } : {}) });
  }

  /** ¿Se puede mover la defensa de `from` a `to`? (Mano de la abuela: sin coste, mismas reglas de casilla.) */
  canMove(from: CellCoord, to: CellCoord): PlacementResult {
    if (!this.grid.inBounds(from)) return { ok: false, reason: 'out_of_bounds' };
    const id = this.grid.occupant(from);
    const kind = id === null ? undefined : this.world.get(id, 'kind');
    if (kind?.kind !== 'defense') return { ok: false, reason: 'occupied' };
    return this.rulesCheck(this.def(kind.defId), to);
  }

  /** Mueve la defensa conservando su salud actual. Devuelve false si no se puede. */
  move(from: CellCoord, to: CellCoord): boolean {
    if (!this.canMove(from, to).ok) return false;
    const id = this.grid.occupant(from);
    const kind = id === null ? undefined : this.world.get(id, 'kind');
    if (id === null || !kind) return false;
    const hp = this.world.get(id, 'health')?.hp;
    this.remove(from);
    this.create(this.def(kind.defId), to, hp);
    this.events.queue('defense/moved', { from: { row: from.row, col: from.col }, to: { row: to.row, col: to.col }, defId: kind.defId });
    return true;
  }

  /** Coloca la defensa si las reglas lo permiten. Devuelve el resultado; la entidad se consulta en la casilla. */
  place(defId: string, cell: CellCoord): PlacementResult {
    const result = this.canPlace(defId, cell);
    if (!result.ok) {
      this.events.queue('placement/rejected', { defId, cell: { row: cell.row, col: cell.col }, reason: result.reason });
      return result;
    }
    const def = this.def(defId);
    if (!this.wallet.trySpend(def.cost, `place:${defId}`)) {
      this.events.queue('placement/rejected', { defId, cell: { row: cell.row, col: cell.col }, reason: 'no_funds' });
      return { ok: false, reason: 'no_funds' };
    }
    this.create(def, cell);
    return result;
  }

  /** Crea la entidad, ocupa la casilla y avisa. Sin reglas ni coste: los comprueban quienes la llaman. */
  private create(def: DefenseDef, cell: CellCoord, hp?: number): EntityId {
    const defId = def.id;
    const { world } = this;
    const id = world.create();
    world.add(id, 'kind', { kind: 'defense', defId });
    world.add(id, 'cell', { row: cell.row, col: cell.col });
    world.add(id, 'faction', { side: 'farm' });
    world.add(id, 'tags', { set: new Set(def.tags) });
    world.add(id, 'defense', { behavior: def.behavior, blocks: def.blocks });
    // `armor` de los datos: porcentaje de daño que se absorbe, por tipo (sin tocar el motor: usa `resist`).
    if (def.armor > 0) world.add(id, 'armor', { flat: 0, resist: Object.fromEntries(ARMORED_TYPES.map((tp) => [tp, 1 - def.armor])), vulnerability: {} });
    if (def.health !== undefined) world.add(id, 'health', { hp: Math.min(hp ?? def.health, def.health), max: def.health });
    this.grid.setOccupant(cell, id);
    behaviorOf(def).onCreate?.({ world, field: this.field }, id, def, cell);
    this.events.queue('defense/placed', { id, defId, cell: { row: cell.row, col: cell.col } });
    return id;
  }

  /** Retira la defensa de la casilla (sin devolución, GAME_DESIGN Q6). Devuelve su id, o null si no había ninguna. */
  remove(cell: CellCoord): EntityId | null {
    if (!this.grid.inBounds(cell)) return null;
    const id = this.grid.occupant(cell);
    if (id === null) return null;
    const kind = this.world.get(id, 'kind');
    if (kind?.kind !== 'defense') return null;
    const def = this.def(kind.defId);
    this.grid.setOccupant(cell, null);
    behaviorOf(def).onRemove?.({ world: this.world, field: this.field }, id, def, cell);
    this.world.destroy(id); // DeathSystem emite `defense/removed` y libera la entidad al final del tick
    return id;
  }
}
