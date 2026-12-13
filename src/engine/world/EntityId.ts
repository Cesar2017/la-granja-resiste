/**
 * Id de entidad = índice (20 bits) | generación (11 bits) << 20. Cabe en un entero positivo de 31 bits.
 * Al reciclar un índice sube la generación, así una referencia antigua nunca apunta a otra entidad.
 */
export type EntityId = number & { readonly __brand: 'EntityId' };

export const INDEX_BITS = 20;
export const INDEX_MASK = (1 << INDEX_BITS) - 1;
export const MAX_ENTITIES = INDEX_MASK + 1;
export const GEN_MASK = (1 << 11) - 1;

export function makeEntityId(index: number, gen: number): EntityId {
  return (((gen & GEN_MASK) << INDEX_BITS) | (index & INDEX_MASK)) as EntityId;
}

export function entityIndex(id: EntityId): number {
  return id & INDEX_MASK;
}

export function entityGen(id: EntityId): number {
  return (id >>> INDEX_BITS) & GEN_MASK;
}
