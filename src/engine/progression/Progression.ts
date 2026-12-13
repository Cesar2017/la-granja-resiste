/**
 * Progresión por desbloqueos (SYSTEMS_SPECIFICATION §14): al ganar un nivel se desbloquean niveles, objetos y poderes.
 * Es genérico: solo maneja ids de texto y no sabe qué son una planta ni una hormiga. Todo es inmutable y puro, para probarlo
 * en Node y guardarlo tal cual.
 */

export interface UnlockSet {
  readonly levels: readonly string[];
  readonly defenses: readonly string[];
  readonly abilities: readonly string[];
}

export interface ProgressionRules {
  /** Orden de los niveles en la selección. */
  readonly levelOrder: readonly string[];
  /** Lo que el jugador tiene desde el primer día. */
  readonly initial: UnlockSet;
  /** Lo que se desbloquea al ganar cada nivel. */
  readonly unlocks: ReadonlyArray<{ readonly onComplete: string; readonly unlock: UnlockSet }>;
}

export interface LevelRecord {
  /** Menor tiempo de simulación (s) con el que se ganó. */
  readonly bestTime?: number;
  /** Mayor fracción de granero que quedó en pie (0–1). */
  readonly granaryLeft?: number;
}

export interface ProgressState {
  readonly unlocked: UnlockSet;
  /** Mejor puntuación por nivel (1–3). Ganar un nivel = tener al menos 1. */
  readonly stars: Readonly<Record<string, number>>;
  readonly records: Readonly<Record<string, LevelRecord>>;
}

export interface Completion {
  readonly levelId: string;
  /** 1–3; 0 (derrota) no se registra como victoria. */
  readonly stars: number;
  readonly time: number;
  readonly granaryLeft: number;
}

export interface CompletionResult {
  readonly state: ProgressState;
  /** Lo que se desbloqueó **ahora** (no lo que ya se tenía): lo que muestra la pantalla de resultados. */
  readonly newlyUnlocked: UnlockSet;
  /** ¿Es la primera vez que se gana este nivel? */
  readonly firstClear: boolean;
}

export const EMPTY_UNLOCKS: UnlockSet = { levels: [], defenses: [], abilities: [] };

/** Une dos listas sin repetir y conservando el orden de la primera aparición. */
function union(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])];
}

function merge(a: UnlockSet, b: UnlockSet): UnlockSet {
  return { levels: union(a.levels, b.levels), defenses: union(a.defenses, b.defenses), abilities: union(a.abilities, b.abilities) };
}

function minus(a: readonly string[], b: readonly string[]): string[] {
  const have = new Set(b);
  return a.filter((x) => !have.has(x));
}

/** Perfil nuevo: solo lo inicial. */
export function initialProgress(rules: ProgressionRules): ProgressState {
  return { unlocked: merge(EMPTY_UNLOCKS, rules.initial), stars: {}, records: {} };
}

/**
 * Pone al día un perfil guardado con las reglas actuales: añade lo inicial y los desbloqueos de todos los niveles ya ganados
 * (así, si una versión nueva añade un objeto a un nivel, quien ya lo ganó lo recibe) y descarta estrellas de niveles que ya no existen.
 */
export function reconcile(rules: ProgressionRules, state: ProgressState): ProgressState {
  const known = new Set(rules.levelOrder);
  const stars = Object.fromEntries(Object.entries(state.stars).filter(([id, s]) => known.has(id) && s > 0));
  const records = Object.fromEntries(Object.entries(state.records).filter(([id]) => known.has(id)));
  let unlocked = merge(state.unlocked, rules.initial);
  for (const u of rules.unlocks) if ((stars[u.onComplete] ?? 0) > 0) unlocked = merge(unlocked, u.unlock);
  return { unlocked, stars, records };
}

/** Registra una victoria: estrellas (la mejor), récords y desbloqueos del nivel. Una derrota (0 estrellas) no cambia nada. */
export function complete(rules: ProgressionRules, state: ProgressState, c: Completion): CompletionResult {
  if (c.stars <= 0 || !rules.levelOrder.includes(c.levelId)) return { state, newlyUnlocked: EMPTY_UNLOCKS, firstClear: false };
  const firstClear = (state.stars[c.levelId] ?? 0) === 0;
  const prev = state.records[c.levelId];
  const record: LevelRecord = {
    bestTime: prev?.bestTime === undefined ? c.time : Math.min(prev.bestTime, c.time),
    granaryLeft: prev?.granaryLeft === undefined ? c.granaryLeft : Math.max(prev.granaryLeft, c.granaryLeft),
  };
  let unlocked = state.unlocked;
  for (const u of rules.unlocks) if (u.onComplete === c.levelId) unlocked = merge(unlocked, u.unlock);
  const next: ProgressState = {
    unlocked,
    stars: { ...state.stars, [c.levelId]: Math.max(state.stars[c.levelId] ?? 0, Math.min(3, Math.round(c.stars))) },
    records: { ...state.records, [c.levelId]: record },
  };
  const newlyUnlocked: UnlockSet = {
    levels: minus(unlocked.levels, state.unlocked.levels),
    defenses: minus(unlocked.defenses, state.unlocked.defenses),
    abilities: minus(unlocked.abilities, state.unlocked.abilities),
  };
  return { state: next, newlyUnlocked, firstClear };
}

export function isLevelUnlocked(state: ProgressState, levelId: string): boolean {
  return state.unlocked.levels.includes(levelId);
}

/** El nivel que sigue al dado en el orden, o null si es el último. */
export function nextLevel(rules: ProgressionRules, levelId: string): string | null {
  const i = rules.levelOrder.indexOf(levelId);
  return i >= 0 ? rules.levelOrder[i + 1] ?? null : null;
}

/** Deja de una lista de ids solo los desbloqueados, sin cambiar el orden (la cartera de un nivel, filtrada por el perfil). */
export function filterUnlocked(ids: readonly string[], unlocked: readonly string[]): string[] {
  const have = new Set(unlocked);
  return ids.filter((id) => have.has(id));
}

/** Estrellas totales (para mostrarlas en la selección de niveles). */
export function totalStars(state: ProgressState): number {
  return Object.values(state.stars).reduce((n, s) => n + s, 0);
}
