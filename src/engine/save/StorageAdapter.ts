/** Almacén clave-valor asíncrono (LocalStorage hoy; IndexedDB para datos grandes en la Fase 12). */
export interface StorageAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** En memoria: para pruebas y como último recurso si el navegador bloquea el almacenamiento. */
export class MemoryStorageAdapter implements StorageAdapter {
  private readonly items = new Map<string, string>();

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.items.get(key) ?? null);
  }

  set(key: string, value: string): Promise<void> {
    this.items.set(key, value);
    return Promise.resolve();
  }

  remove(key: string): Promise<void> {
    this.items.delete(key);
    return Promise.resolve();
  }
}

/** Envuelve `Storage` (localStorage). Sus errores (cuota, modo privado) salen como promesas rechazadas. */
export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly storage: Storage) {}

  get(key: string): Promise<string | null> {
    return this.run(() => this.storage.getItem(key));
  }

  set(key: string, value: string): Promise<void> {
    return this.run(() => this.storage.setItem(key, value));
  }

  remove(key: string): Promise<void> {
    return this.run(() => this.storage.removeItem(key));
  }

  private run<T>(fn: () => T): Promise<T> {
    try {
      return Promise.resolve(fn());
    } catch (err) {
      return Promise.reject(err instanceof Error ? err : new Error(String(err)));
    }
  }
}
