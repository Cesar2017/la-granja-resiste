import es from '../data/i18n/es.json';

export type TextKey = keyof typeof es;

/** Todo texto visible al jugador sale de aquí (SKILL §6). Una clave inexistente se ve como `⚠clave`. */
export function t(key: TextKey): string {
  const value = (es as Record<string, string>)[key];
  return value ?? `⚠${key}`;
}

export const allTextKeys = (): string[] => Object.keys(es);

/** Texto con clave calculada y huecos `{nombre}` (p. ej. `tx('levels.best', { time: '4:30' })`). */
export function tx(key: string, vars: Readonly<Record<string, string | number>> = {}): string {
  const value = (es as Record<string, string>)[key] ?? `⚠${key}`;
  return value.replace(/\{(\w+)\}/g, (m, name: string) => String(vars[name] ?? m));
}
