import type { ActionMapping } from './types';

/** Une dos mapeos acción → controles: primero los de `base` y después los de `extra` (sin repetir). Los índices de `base` no cambian. */
export function mergeMappings(base: ActionMapping, extra: ActionMapping): ActionMapping {
  const out: Record<string, readonly string[]> = { ...base };
  for (const [action, controls] of Object.entries(extra)) {
    out[action] = [...new Set([...(base[action] ?? []), ...controls])];
  }
  return out;
}
