/**
 * Logros por datos: cada uno vigila una estadística acumulada y un umbral. Genérico y puro: no sabe qué significa cada
 * estadística (lo decide quien la suma).
 */
export type Stats = Readonly<Record<string, number>>;

export interface AchievementRule {
  readonly id: string;
  readonly stat: string;
  readonly gte: number;
}

/** Suma `delta` a las estadísticas (devuelve un objeto nuevo). */
export function addStats(stats: Stats, delta: Stats): Stats {
  const out: Record<string, number> = { ...stats };
  for (const [k, v] of Object.entries(delta)) out[k] = (out[k] ?? 0) + v;
  return out;
}

/** Logros cuyo umbral se cumple y que aún no se tenían, en el orden de las reglas. */
export function newAchievements(rules: readonly AchievementRule[], stats: Stats, owned: readonly string[]): string[] {
  const have = new Set(owned);
  return rules.filter((r) => !have.has(r.id) && (stats[r.stat] ?? 0) >= r.gte).map((r) => r.id);
}
