import { z } from 'zod';
import type { Logger } from '../../engine/core/Logger';
import { Id } from '../../engine/data/common';
import {
  addStats,
  complete,
  filterUnlocked,
  initialProgress,
  isLevelUnlocked,
  newAchievements,
  reconcile,
  type AchievementRule,
  type Completion,
  type CompletionResult,
  type ProgressState,
  type ProgressionRules,
} from '../../engine/progression';
import { SettingsStore, type LoadStatus, type StorageAdapter } from '../../engine/save';

export const PROGRESS_KEY = 'lgr:progress';

/** Lo que se guarda del avance del jugador (SYSTEMS_SPECIFICATION §22). Los récords y estadísticas de logros llegan después. */
export const ProgressDataSchema = z.strictObject({
  version: z.literal(1),
  unlocked: z.strictObject({ levels: z.array(Id), defenses: z.array(Id), abilities: z.array(Id) }),
  stars: z.record(Id, z.number().int().min(0).max(3)),
  records: z.record(Id, z.strictObject({ bestTime: z.number().nonnegative().optional(), granaryLeft: z.number().min(0).max(1).optional() })),
  /** Dificultad elegida (por defecto `normal`), logros ganados y estadísticas acumuladas. Opcionales: los guardados antiguos no los traen. */
  difficulty: Id.optional(),
  achievements: z.array(Id).default([]),
  stats: z.record(z.string(), z.number()).default({}),
});

export type ProgressData = z.infer<typeof ProgressDataSchema>;

/** Lo que se suma a las estadísticas al ganar un nivel. */
export interface WinStats {
  readonly antsDefeated: number;
  readonly crumbs: number;
}

/** Resultado de registrar una victoria: lo desbloqueado (`complete`) y los logros nuevos. */
export interface WinResult extends CompletionResult {
  readonly newAchievements: readonly string[];
}

interface Extra {
  readonly difficulty: string;
  readonly achievements: readonly string[];
  readonly stats: Readonly<Record<string, number>>;
}

const DEFAULT_DIFFICULTY_ID = 'normal';

const toData = (s: ProgressState, extra: Extra): ProgressData => ({
  version: 1,
  unlocked: { levels: [...s.unlocked.levels], defenses: [...s.unlocked.defenses], abilities: [...s.unlocked.abilities] },
  stars: { ...s.stars },
  difficulty: extra.difficulty,
  achievements: [...extra.achievements],
  stats: { ...extra.stats },
  records: Object.fromEntries(Object.entries(s.records).map(([k, r]) => [k, { ...(r.bestTime !== undefined ? { bestTime: r.bestTime } : {}), ...(r.granaryLeft !== undefined ? { granaryLeft: r.granaryLeft } : {}) }])),
});

/**
 * Avance del jugador: niveles ganados con sus estrellas y lo desbloqueado (niveles, objetos y poderes). Envuelve las reglas puras
 * de `engine/progression` y las guarda con el mismo almacén versionado de los ajustes (clave propia). Nunca lanza al cargar:
 * ante un guardado ausente o corrupto empieza de cero, y siempre se pone al día con las reglas actuales (`reconcile`).
 */
export class ProgressService {
  private readonly store: SettingsStore<ProgressData>;
  private state: ProgressState;
  private extra: Extra = { difficulty: DEFAULT_DIFFICULTY_ID, achievements: [], stats: {} };

  constructor(
    adapter: StorageAdapter,
    private readonly rules: ProgressionRules,
    logger?: Logger,
    private readonly achievementRules: readonly AchievementRule[] = [],
  ) {
    this.state = initialProgress(rules);
    this.store = new SettingsStore(adapter, PROGRESS_KEY, ProgressDataSchema, toData(this.state, this.extra), logger, { version: 1 });
  }

  /** Cómo salió la carga del avance (para avisar si se recuperó una copia). */
  get loadStatus(): LoadStatus {
    return this.store.loadStatus;
  }

  get current(): ProgressState {
    return this.state;
  }

  async load(): Promise<ProgressState> {
    const data = await this.store.load();
    this.state = reconcile(this.rules, data);
    this.extra = { difficulty: data.difficulty ?? DEFAULT_DIFFICULTY_ID, achievements: data.achievements, stats: data.stats };
    return this.state;
  }

  isLevelUnlocked(levelId: string): boolean {
    return isLevelUnlocked(this.state, levelId);
  }

  /** Objetos del nivel que el jugador ya tiene, en el orden del nivel. */
  availableDefenses(ids: readonly string[]): string[] {
    return filterUnlocked(ids, this.state.unlocked.defenses);
  }

  availableAbilities(ids: readonly string[]): string[] {
    return filterUnlocked(ids, this.state.unlocked.abilities);
  }

  /** Dificultad elegida (id de `difficulty.json`). */
  get difficulty(): string {
    return this.extra.difficulty;
  }

  get achievements(): readonly string[] {
    return this.extra.achievements;
  }

  get stats(): Readonly<Record<string, number>> {
    return this.extra.stats;
  }

  async setDifficulty(id: string): Promise<void> {
    this.extra = { ...this.extra, difficulty: id };
    await this.store.save(toData(this.state, this.extra));
  }

  /**
   * Registra una victoria y la guarda: estrellas, récords, desbloqueos, estadísticas y logros. Una derrota (0 estrellas) no cambia
   * nada. Devuelve lo que se desbloqueó y los logros ganados *ahora*.
   */
  async recordWin(c: Completion, stats: WinStats = { antsDefeated: 0, crumbs: 0 }): Promise<WinResult> {
    const result = complete(this.rules, this.state, c);
    if (result.state === this.state) return { ...result, newAchievements: [] };
    const levelsWon = Object.values(result.state.stars).filter((n) => n > 0).length;
    const summed = addStats(this.extra.stats, {
      wins: 1,
      antsDefeated: stats.antsDefeated,
      crumbs: stats.crumbs,
      flawlessWins: c.granaryLeft >= 1 ? 1 : 0,
      threeStarWins: c.stars >= 3 ? 1 : 0,
    });
    const nextStats = { ...summed, levelsWon };
    const earned = newAchievements(this.achievementRules, nextStats, this.extra.achievements);
    this.state = result.state;
    this.extra = { ...this.extra, stats: nextStats, achievements: [...this.extra.achievements, ...earned] };
    await this.store.save(toData(this.state, this.extra));
    return { ...result, newAchievements: earned };
  }

  /** Borra el avance (ajustes del jugador → «reiniciar progreso», Fase 11). */
  async reset(): Promise<void> {
    this.state = initialProgress(this.rules);
    this.extra = { difficulty: DEFAULT_DIFFICULTY_ID, achievements: [], stats: {} };
    await this.store.save(toData(this.state, this.extra));
  }
}
