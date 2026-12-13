import type { z } from 'zod';
import { GameError } from '../core/errors';
import type { Logger } from '../core/Logger';
import { canonicalJson, checksum, migrate, type Migration } from './migrations';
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

/** Cómo terminó la última carga: `default` = sin guardado; `backup` = el principal estaba mal y se usó la copia; `reset` = todo estaba mal. */
export type LoadStatus = 'default' | 'ok' | 'migrated' | 'backup' | 'reset';

export interface StoreOptions {
  /** Pasos `v(n)→v(n+1)`; el guardado se lleva a `version` antes de validarlo. */
  readonly migrations?: readonly Migration[];
  readonly version?: number;
}

/** Campo de la suma de control dentro del JSON guardado (no forma parte de los datos). */
const SUM_FIELD = '_sum';

/**
 * Persistencia versionada de los ajustes del jugador (SYSTEMS_SPECIFICATION §22, versión de la Fase 1).
 * - Carga: principal → copia de seguridad → valores por defecto. Nunca lanza.
 * - Un guardado antiguo al que le faltan campos nuevos se completa con los valores por defecto.
 * - Migraciones: un guardado de una versión anterior pasa por los pasos `v(n)→v(n+1)`; uno de una versión **posterior** no se
 *   toca (se usa la copia o los valores por defecto, y el original queda en `<clave>:corrupt` para no perderlo).
 * - Suma de control: cada guardado lleva `_sum`; si no coincide al cargar, se trata como corrupto. Sin `_sum` (guardados
 *   anteriores a la Fase 12) se acepta.
 * - Guardado: copia el principal anterior a `<clave>:bak`, escribe y verifica leyendo de vuelta.
 */
export class SettingsStore<T extends object> {
  private value: T;
  private status: LoadStatus = 'default';

  constructor(
    private readonly adapter: StorageAdapter,
    private readonly key: string,
    private readonly schema: z.ZodType<T>,
    private readonly defaults: T,
    private readonly logger?: Logger,
    private readonly options: StoreOptions = {},
  ) {
    this.value = defaults;
  }

  get current(): T {
    return this.value;
  }

  /** Cómo salió la última carga (para avisar al jugador si se recuperó una copia). */
  get loadStatus(): LoadStatus {
    return this.status;
  }

  async load(): Promise<T> {
    let sawData = false;
    for (const key of [this.key, `${this.key}:bak`]) {
      let raw: string | null;
      try {
        raw = await this.adapter.get(key);
      } catch (err) {
        this.logger?.warn(`No se pudo leer "${key}"`, err);
        continue;
      }
      if (raw === null) continue;
      sawData = true;
      try {
        const json: unknown = JSON.parse(raw);
        if (!isObject(json)) throw new Error('no es un objeto');
        const { [SUM_FIELD]: sum, ...data } = json;
        if (sum !== undefined && sum !== checksum(canonicalJson(data))) throw new Error('la suma de control no coincide');
        let current: Json = data;
        let migrated = false;
        if (this.options.version !== undefined) {
          const m = migrate(data, this.options.migrations ?? [], this.options.version);
          if (!m.ok) throw new Error(`no se puede migrar (${m.reason})`);
          current = m.data;
          migrated = m.migrated;
        }
        const parsed = this.schema.safeParse(mergeDefaults(this.defaults, current));
        if (parsed.success) {
          this.value = parsed.data;
          this.status = key === this.key ? (migrated ? 'migrated' : 'ok') : 'backup';
          return this.value;
        }
        this.logger?.warn(`Ajustes inválidos en "${key}"`, parsed.error.issues);
      } catch (err) {
        this.logger?.warn(`Ajustes corruptos en "${key}"`, err);
      }
      // Lo que no se pudo leer se conserva aparte (solo la primera vez) para poder recuperarlo a mano.
      if (key === this.key) await this.keepCorrupt(raw);
    }
    this.value = this.defaults;
    this.status = sawData ? 'reset' : 'default';
    return this.value;
  }

  async save(next: T): Promise<void> {
    const parsed = this.schema.safeParse(next);
    if (!parsed.success) throw new GameError('save/invalid', 'Ajustes inválidos', { issues: parsed.error.issues });
    const json = JSON.stringify({ ...parsed.data, [SUM_FIELD]: checksum(canonicalJson(parsed.data)) });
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

  private async keepCorrupt(raw: string): Promise<void> {
    try {
      if ((await this.adapter.get(`${this.key}:corrupt`)) === null) await this.adapter.set(`${this.key}:corrupt`, raw);
    } catch {
      // sin sitio donde guardarlo: no pasa nada
    }
  }
}
