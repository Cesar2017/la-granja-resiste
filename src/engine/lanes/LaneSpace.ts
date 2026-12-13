import type { EntityId } from '../world/EntityId';
import type { Layer } from '../world/components';
import type { World } from '../world/World';

interface Entry {
  readonly id: EntityId;
  readonly x: number;
}

/**
 * Índice espacial por carril (SYSTEMS_SPECIFICATION §5). Se reconstruye UNA vez por tick con `rebuild(world)`
 * a partir de `lanePos`; las consultas posteriores son de solo lectura y deterministas (orden por x, luego por id).
 * Una entidad en transición de carril cuenta en el carril de destino desde que `lane` lo refleja (el sistema de
 * movimiento actualiza `lanePos.lane` al pasar la mitad).
 */
export class LaneSpace {
  private readonly byLane: Map<Layer, Entry[]>[];

  constructor(readonly lanes: number) {
    this.byLane = Array.from({ length: lanes }, () => new Map<Layer, Entry[]>());
  }

  /** Reconstruye el índice con todas las entidades que tengan `lanePos`. */
  rebuild(world: World): void {
    for (const m of this.byLane) for (const list of m.values()) list.length = 0;
    for (const id of world.query('lanePos')) {
      const p = world.get(id, 'lanePos');
      if (!p || p.lane < 0 || p.lane >= this.lanes) continue;
      const m = this.byLane[p.lane];
      if (!m) continue;
      let list = m.get(p.layer);
      if (!list) m.set(p.layer, (list = []));
      list.push({ id, x: p.x });
    }
    for (const m of this.byLane) for (const list of m.values()) list.sort((a, b) => a.x - b.x || a.id - b.id);
  }

  canEnterLane(lane: number, _x: number): boolean {
    return Number.isInteger(lane) && lane >= 0 && lane < this.lanes;
  }

  /** Entidades del carril ordenadas por x ascendente (de la capa pedida, o de todas). */
  inLane(lane: number, layer?: Layer): readonly EntityId[] {
    return this.entries(lane, layer).map((e) => e.id);
  }

  /** La primera entidad que cumple `filter` a partir de `x` en la dirección `dir` (-1 = hacia el granero), excluyendo `x` exacto de `exclude`. */
  firstAhead(lane: number, x: number, dir: -1 | 1, filter: (id: EntityId) => boolean = () => true, layer?: Layer): EntityId | null {
    const list = this.entries(lane, layer);
    if (dir === 1) {
      for (const e of list) if (e.x > x && filter(e.id)) return e.id;
    } else {
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (e && e.x < x && filter(e.id)) return e.id;
      }
    }
    return null;
  }

  /** Entidades con `x0 <= x <= x1` en el carril. */
  inRange(lane: number, x0: number, x1: number, filter: (id: EntityId) => boolean = () => true, layer?: Layer): EntityId[] {
    const lo = Math.min(x0, x1);
    const hi = Math.max(x0, x1);
    return this.entries(lane, layer)
      .filter((e) => e.x >= lo && e.x <= hi && filter(e.id))
      .map((e) => e.id);
  }

  /** Entidades en los carriles `centerLane ± radius` con `|x - cx| <= radius` (área cuadrada, p. ej. el aspersor 3×3 con radio 1). */
  inArea(centerLane: number, cx: number, radius: number, filter: (id: EntityId) => boolean = () => true, layer?: Layer): EntityId[] {
    const out: EntityId[] = [];
    for (let lane = centerLane - radius; lane <= centerLane + radius; lane++) {
      if (lane < 0 || lane >= this.lanes) continue;
      out.push(...this.inRange(lane, cx - radius, cx + radius, filter, layer));
    }
    return out;
  }

  private entries(lane: number, layer?: Layer): Entry[] {
    const m = this.byLane[lane];
    if (!m) return [];
    if (layer) return m.get(layer) ?? [];
    return [...m.values()].flat().sort((a, b) => a.x - b.x || a.id - b.id);
  }
}
