/** Un paso de migración: pasa un guardado de la versión `from` a la `from + 1`. Puro: no toca el objeto recibido. */
export interface Migration {
  readonly from: number;
  readonly migrate: (data: Record<string, unknown>) => Record<string, unknown>;
}

export type MigrationResult =
  | { readonly ok: true; readonly data: Record<string, unknown>; readonly migrated: boolean }
  | { readonly ok: false; readonly reason: 'no_version' | 'newer' | 'gap' };

/**
 * Lleva un guardado a `target` aplicando los pasos en orden. Falla (sin lanzar) si no trae versión, si es de una versión
 * **posterior** a la que conoce el juego (no se debe pisar con datos recortados) o si falta algún paso intermedio.
 */
export function migrate(raw: Record<string, unknown>, steps: readonly Migration[], target: number): MigrationResult {
  let version = raw['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { ok: false, reason: 'no_version' };
  if (version > target) return { ok: false, reason: 'newer' };
  let data = raw;
  let migrated = false;
  while (version < target) {
    const step = steps.find((s) => s.from === version);
    if (!step) return { ok: false, reason: 'gap' };
    data = { ...step.migrate(data), version: version + 1 };
    version += 1;
    migrated = true;
  }
  return { ok: true, data, migrated };
}

/** JSON con las claves ordenadas: la misma información da siempre el mismo texto (para la suma de control). */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .filter((k) => o[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Suma de control FNV-1a de 32 bits en hexadecimal. Detecta guardados cortados o editados a mano; no es seguridad. */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
