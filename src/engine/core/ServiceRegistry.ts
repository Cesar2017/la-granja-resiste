import { GameError } from './errors';

export interface ServiceKey<T> {
  readonly name: string;
  /** Solo para inferencia de tipos; nunca se lee. */
  readonly __type?: T;
}

export function createServiceKey<T>(name: string): ServiceKey<T> {
  return { name };
}

export class ServiceRegistry {
  private readonly items = new Map<ServiceKey<unknown>, unknown>();

  register<T>(key: ServiceKey<T>, service: T): void {
    if (this.items.has(key)) throw new GameError('services/duplicate', `Servicio ya registrado: ${key.name}`);
    this.items.set(key, service);
  }

  get<T>(key: ServiceKey<T>): T {
    if (!this.items.has(key)) throw new GameError('services/missing', `Servicio no registrado: ${key.name}`);
    return this.items.get(key) as T;
  }

  has(key: ServiceKey<unknown>): boolean {
    return this.items.has(key);
  }

  clear(): void {
    this.items.clear();
  }
}
