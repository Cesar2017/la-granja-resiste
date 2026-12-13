import type { z } from 'zod';
import { GameError } from '../core/errors';
import type { Logger } from '../core/Logger';
import type { StorageAdapter } from './StorageAdapter';

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Superpone `input` a `defaults` (solo objetos; los arrays y los valores simples se reemplazan). */
export function mergeDefaults(defaults: unknown, input: unknown): unknown {
  if (!isObject(defaults) || !isObject(input)) return input;
  const out: Json = { ...defaults };
  for (const [k, v] of Object.entries(input)) out[k] = k in defaults ? mergeDefaults(defaults[k], v) : v;
  return out;
}

/**
 * Persistencia versionada de los ajustes del jugador (SYSTEMS_SPECIFICATION §22, versión de la Fase 1).
 * - Carga: principal → copia de seguridad → valores por defecto. Nunca lanza.
 * - Un guardado antiguo al que le faltan campos nuevos se completa con los valores por defecto.
 * - Guardado: copia el principal anterior a `<clave>:bak`, escribe y verifica leyendo de vuelta.
 * Las migraciones entre versiones llegan en la Fase 12.
 */
export class SettingsStore<T extends object> {
  private value: T;

  constructor(
    private readonly adapter: StorageAdapter,
    private readonly key: string,
    private readonly schema: z.ZodType<T>,
    private readonly defaults: T,
    private readonly logger?: Logger,
  ) {
    this.value = defaults;
  }

  get current(): T {
    return this.value;
  }

  async load(): Promise<T> {
    for (const key of [this.key, `${this.key}:bak`]) {
      let raw: string | null;
      try {
        raw = await this.adapter.get(key);
      } catch (err) {
        this.logger?.warn(`No se pudo leer "${key}"`, err);
        continue;
      }
      if (raw === null) continue;
      try {
        const parsed = this.schema.safeParse(mergeDefaults(this.defaults, JSON.parse(raw)));
        if (parsed.success) {
          this.value = parsed.data;
          return this.value;
        }
        this.logger?.warn(`Ajustes inválidos en "${key}"`, parsed.error.issues);
      } catch (err) {
        this.logger?.warn(`Ajustes corruptos en "${key}"`, err);
      }
    }
    this.value = this.defaults;
    return this.value;
  }

  async save(next: T): Promise<void> {
    const parsed = this.schema.safeParse(next);
    if (!parsed.success) throw new GameError('save/invalid', 'Ajustes inválidos', { issues: parsed.error.issues });
    const json = JSON.stringify(parsed.data);
    try {
      const previous = await this.adapter.get(this.key);
      if (previous !== null) await this.adapter.set(`${this.key}:bak`, previous);
      await this.adapter.set(this.key, json);
      if ((await this.adapter.get(this.key)) !== json) throw new GameError('save/verify_failed', 'La verificación del guardado falló');
    } catch (err) {
      if (err instanceof GameError) throw err;
      throw new GameError('save/write_failed', 'No se pudieron guardar los ajustes', { cause: String(err) });
    }
    this.value = parsed.data;
  }
}
