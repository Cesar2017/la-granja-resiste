import { GameError } from '../core/errors';

export interface ContentKey<T> {
  readonly name: string;
  /** Solo para inferencia de tipos; nunca se lee. */
  readonly __type?: T;
}

export function contentKey<T>(name: string): ContentKey<T> {
  return { name };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

/** Definiciones de contenido inmutables, ya validadas. Los sistemas solo leen de aquí. */
export class ContentRegistry {
  private readonly items = new Map<string, unknown>();

  provide<T>(key: ContentKey<T>, value: T): void {
    if (this.items.has(key.name)) throw new GameError('content/duplicate', `Contenido ya registrado: ${key.name}`);
    this.items.set(key.name, deepFreeze(value));
  }

  get<T>(key: ContentKey<T>): Readonly<T> {
    if (!this.items.has(key.name)) throw new GameError('content/missing', `Contenido no registrado: ${key.name}`);
    return this.items.get(key.name) as Readonly<T>;
  }

  has(key: ContentKey<unknown>): boolean {
    return this.items.has(key.name);
  }

  /** Busca una definición por `id` en una tabla (array de objetos con id). */
  getById<T extends { readonly id: string }>(key: ContentKey<readonly T[]>, id: string): T {
    const found = this.get(key).find((d) => d.id === id);
    if (!found) throw new GameError('content/unknown_id', `No existe "${id}" en ${key.name}`, { id });
    return found;
  }
}
