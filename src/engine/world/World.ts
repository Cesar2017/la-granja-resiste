import { GameError } from '../core/errors';
import type { Components } from './components';
import { type EntityId, MAX_ENTITIES, entityGen, entityIndex, makeEntityId, GEN_MASK } from './EntityId';

type Stores<C> = { [K in keyof C]?: Map<number, C[K]> };

/**
 * Mini-ECS (ADR-003): entidades = ids, datos = almacenes de componentes por tipo.
 * - destroy() es diferido: la entidad sigue viva hasta flushDestroyed() (lo llama DeathSystem).
 * - Los índices se reciclan con generación creciente.
 * - Los recorridos son deterministas: el orden es el de inserción en el almacén más pequeño.
 */
export class World<C extends object = Components> {
  private readonly generations: number[] = [];
  private readonly alive: boolean[] = [];
  private readonly freeIndices: number[] = [];
  private readonly stores: Stores<C> = {};
  private pendingDestroy: EntityId[] = [];
  private aliveCount = 0;

  create(): EntityId {
    let index = this.freeIndices.pop();
    if (index === undefined) {
      index = this.generations.length;
      if (index >= MAX_ENTITIES) throw new GameError('world/full', 'Se superó el máximo de entidades', { max: MAX_ENTITIES });
      this.generations.push(0);
      this.alive.push(false);
    }
    this.alive[index] = true;
    this.aliveCount += 1;
    return makeEntityId(index, this.generations[index] ?? 0);
  }

  /** Marca la entidad para destruir. Sigue existiendo hasta flushDestroyed(). */
  destroy(id: EntityId): void {
    if (!this.isAlive(id) || this.pendingDestroy.includes(id)) return;
    this.pendingDestroy.push(id);
  }

  isPendingDestroy(id: EntityId): boolean {
    return this.pendingDestroy.includes(id);
  }

  /** Destruye de verdad las entidades marcadas. Devuelve cuántas. */
  flushDestroyed(): number {
    const batch = this.pendingDestroy;
    this.pendingDestroy = [];
    for (const id of batch) {
      const index = entityIndex(id);
      for (const store of Object.values<Map<number, unknown> | undefined>(this.stores as Record<string, Map<number, unknown> | undefined>)) {
        store?.delete(index);
      }
      this.alive[index] = false;
      this.generations[index] = ((this.generations[index] ?? 0) + 1) & GEN_MASK;
      this.freeIndices.push(index);
      this.aliveCount -= 1;
    }
    return batch.length;
  }

  /** ¿Existe esta entidad (misma generación y no reciclada)? */
  isAlive(id: EntityId): boolean {
    const index = entityIndex(id);
    return this.alive[index] === true && this.generations[index] === entityGen(id);
  }

  get count(): number {
    return this.aliveCount;
  }

  add<K extends keyof C>(id: EntityId, k: K, v: C[K]): void {
    this.assertAlive(id, 'add');
    let store = this.stores[k];
    if (!store) {
      store = new Map<number, C[K]>();
      this.stores[k] = store;
    }
    store.set(entityIndex(id), v);
  }

  remove<K extends keyof C>(id: EntityId, k: K): void {
    if (!this.isAlive(id)) return;
    this.stores[k]?.delete(entityIndex(id));
  }

  get<K extends keyof C>(id: EntityId, k: K): C[K] | undefined {
    if (!this.isAlive(id)) return undefined;
    return this.stores[k]?.get(entityIndex(id));
  }

  has<K extends keyof C>(id: EntityId, k: K): boolean {
    return this.isAlive(id) && (this.stores[k]?.has(entityIndex(id)) ?? false);
  }

  /** Entidades vivas con TODOS los componentes pedidos. Incluye las marcadas para destruir. */
  query<K extends keyof C>(...ks: K[]): EntityId[] {
    const first = ks[0];
    if (first === undefined) return [];
    let smallest: Map<number, C[K]> | undefined = this.stores[first];
    for (const k of ks) {
      const s = this.stores[k];
      if (!s) return [];
      if (!smallest || s.size < smallest.size) smallest = s;
    }
    const out: EntityId[] = [];
    if (!smallest) return out;
    for (const index of smallest.keys()) {
      if (ks.every((k) => this.stores[k]?.has(index))) {
        out.push(makeEntityId(index, this.generations[index] ?? 0));
      }
    }
    return out;
  }

  clear(): void {
    this.generations.length = 0;
    this.alive.length = 0;
    this.freeIndices.length = 0;
    this.pendingDestroy = [];
    this.aliveCount = 0;
    for (const k of Object.keys(this.stores) as Array<keyof C>) delete this.stores[k];
  }

  private assertAlive(id: EntityId, op: string): void {
    if (!this.isAlive(id)) throw new GameError('world/dead_entity', `Operación "${op}" sobre una entidad inexistente`, { id });
  }
}
