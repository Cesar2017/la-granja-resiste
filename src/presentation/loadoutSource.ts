import type Phaser from 'phaser';
import { CONTENT } from '../game/content/loadContent';
import type { LevelDef } from '../game/content/schemas/levels';
import { applyDifficulty } from '../game/levels/difficulty';
import { resolveLoadout } from '../game/levels/loadout';
import { PROGRESS_SERVICE, SETTINGS_SERVICE, getContent, getCore, isDebugAvailable, isTestMode } from './AppContext';

/** Nivel por defecto (el primero). */
export const LEVEL_ID = 'huerto_manana';

/** Clave del registro de Phaser donde la pantalla de niveles deja el nivel elegido. */
export const LEVEL_REGISTRY_KEY = 'levelId';

/** Id del nivel a jugar: `?level=<id>` (depuración o pruebas) > el elegido en la pantalla de niveles > el primero. */
export function selectedLevelId(scene: Phaser.Scene): string {
  const levels = getContent(scene).get(CONTENT.levels);
  if (isDebugAvailable() || isTestMode()) {
    const wanted = new URLSearchParams(window.location.search).get('level');
    if (wanted && levels.some((l) => l.id === wanted)) return wanted;
  }
  const chosen: unknown = scene.registry.get(LEVEL_REGISTRY_KEY);
  return typeof chosen === 'string' && levels.some((l) => l.id === chosen) ? chosen : LEVEL_ID;
}

export function chooseLevel(scene: Phaser.Scene, levelId: string): void {
  scene.registry.set(LEVEL_REGISTRY_KEY, levelId);
}

/**
 * Nivel a jugar con solo lo que el jugador tiene desbloqueado (objetos y poderes) y con la dificultad elegida aplicada. En
 * pruebas (`?test=1`) y con `?unlockAll=1` en depuración se usa el nivel completo, para que los smokes y las herramientas no
 * dependan del perfil guardado; `?difficulty=<id>` fuerza una dificultad en depuración y pruebas.
 */
export function currentLevel(scene: Phaser.Scene): LevelDef | undefined {
  const content = getContent(scene);
  let level = content.get(CONTENT.levels).find((l) => l.id === selectedLevelId(scene));
  if (!level) return level;
  const params = new URLSearchParams(window.location.search);
  const dev = isDebugAvailable() || isTestMode();
  let difficultyId = dev ? params.get('difficulty') : null;
  if (!isTestMode() && !(isDebugAvailable() && params.get('unlockAll') === '1')) {
    try {
      const progress = getCore(scene).services.get(PROGRESS_SERVICE);
      level = { ...level, defenses: progress.availableDefenses(level.defenses), abilities: progress.availableAbilities(level.abilities) };
      difficultyId = difficultyId ?? progress.difficulty;
    } catch {
      // sin avance disponible: nivel completo
    }
  }
  const difficulty = difficultyId ? content.get(CONTENT.difficulty).find((d) => d.id === difficultyId) : undefined;
  return difficulty ? applyDifficulty(level, difficulty, content.get(CONTENT.balance).economy.startGrains) : level;
}

/** ¿Hay que elegir objetos antes de jugar? (la cartera del nivel es mayor que lo que se puede llevar). */
export function needsLoadoutChoice(level: LevelDef | undefined): boolean {
  if (level?.loadoutSize === undefined || level.defenses.length <= level.loadoutSize) return false;
  // Las pruebas de navegador (`?test=1`) saltan la pantalla salvo que pidan `&pick=1`.
  return !isTestMode() || new URLSearchParams(window.location.search).get('pick') === '1';
}

/** Lista de `?loadout=a,b,c`: solo en depuración o en pruebas (los smokes eligen sus objetos así). */
function urlLoadout(): string[] | undefined {
  if (!isDebugAvailable() && !isTestMode()) return undefined;
  const raw = new URLSearchParams(window.location.search).get('loadout');
  return raw ? raw.split(',').filter((s) => s.length > 0) : undefined;
}

/** Última selección guardada del nivel (no se lee en pruebas, para que no dependa del perfil del navegador). */
export function savedLoadout(scene: Phaser.Scene, levelId: string): string[] | undefined {
  if (isTestMode()) return undefined;
  try {
    return getCore(scene).services.get(SETTINGS_SERVICE).current.loadouts[levelId];
  } catch {
    return undefined;
  }
}

export function saveLoadout(scene: Phaser.Scene, levelId: string, ids: readonly string[]): void {
  if (isTestMode()) return;
  try {
    const store = getCore(scene).services.get(SETTINGS_SERVICE);
    void store.save({ ...store.current, loadouts: { ...store.current.loadouts, [levelId]: [...ids] } }).catch(() => undefined);
  } catch {
    // sin ajustes disponibles: la selección vale solo para esta partida
  }
}

/** Objetos de la barra del nivel: `?loadout=` > la elegida en la pantalla de selección > la guardada > los primeros N. */
export function slotsFor(scene: Phaser.Scene, level: LevelDef, chosen: readonly string[] | undefined): string[] {
  return resolveLoadout(level.defenses, urlLoadout() ?? chosen ?? savedLoadout(scene, level.id), level.loadoutSize);
}
