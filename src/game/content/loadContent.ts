import { ContentRegistry, contentKey, type DataIssue, ContentValidationError, zodIssues } from '../../engine/data';
import { TerrainFileSchema, type TerrainDefData } from '../../engine/grid/terrainSchema';
import { ActionsFileSchema, ContextsFileSchema, InputConflictResolver, MappingFileSchema, type ActionDef, type ActionMapping, type ContextDef } from '../../engine/input';
import { BalanceSchema, type Balance } from './schemas/balance';
import { AntsFileSchema, crossCheckAnts, type AntDef } from './schemas/ants';
import { DefensesFileSchema, crossCheckDefenses, type DefenseDef } from './schemas/defenses';
import { StatusFileSchema, crossCheckStatus, type StatusDefData } from './schemas/statusEffects';
import { ProjectilesFileSchema, crossCheckProjectiles, type ProjectileDef } from './schemas/projectiles';
import { ProgressionSchema, crossCheckProgression, type ProgressionDef } from './schemas/progression';
import { AchievementsFileSchema, crossCheckAchievements, type AchievementDef } from './schemas/achievements';
import { DifficultyFileSchema, crossCheckDifficulty, type DifficultyDef } from './schemas/difficulty';
import { TutorialSchema, crossCheckTutorial, type TutorialDef } from './schemas/tutorial';
import { ScenariosFileSchema, crossCheckScenarios, type ScenarioDef } from './schemas/scenarios';
import { LevelsFileSchema, crossCheckLevels, type LevelDef } from './schemas/levels';
import { AbilitiesFileSchema, crossCheckAbilities, type AbilityDefData } from './schemas/abilities';
import { AnimationsFileSchema, crossCheckAnimations, type AnimationsFile } from './schemas/animations';
import { AssetsManifestSchema, crossCheckAssets, type AssetsManifest } from './schemas/assetsManifest';

/** Claves tipadas del contenido. */
export const CONTENT = {
  terrain: contentKey<readonly TerrainDefData[]>('terrain'),
  balance: contentKey<Balance>('balance'),
  inputActions: contentKey<readonly ActionDef[]>('inputActions'),
  inputContexts: contentKey<readonly ContextDef[]>('inputContexts'),
  inputMapping: contentKey<ActionMapping>('inputMapping'),
  inputPadMapping: contentKey<ActionMapping>('inputPadMapping'),
  ants: contentKey<readonly AntDef[]>('ants'),
  defenses: contentKey<readonly DefenseDef[]>('defenses'),
  statusEffects: contentKey<readonly StatusDefData[]>('statusEffects'),
  projectiles: contentKey<readonly ProjectileDef[]>('projectiles'),
  abilities: contentKey<readonly AbilityDefData[]>('abilities'),
  levels: contentKey<readonly LevelDef[]>('levels'),
  scenarios: contentKey<readonly ScenarioDef[]>('scenarios'),
  progression: contentKey<ProgressionDef>('progression'),
  difficulty: contentKey<readonly DifficultyDef[]>('difficulty'),
  tutorial: contentKey<TutorialDef>('tutorial'),
  achievements: contentKey<readonly AchievementDef[]>('achievements'),
  animations: contentKey<AnimationsFile>('animations'),
  assetsManifest: contentKey<AssetsManifest>('assetsManifest'),
} as const;

/** JSON crudo, tal como se lee de disco o se importa. Cada fase añade su archivo aquí. */
export interface RawContent {
  readonly terrain: unknown;
  readonly balance: unknown;
  readonly inputActions: unknown;
  readonly inputContexts: unknown;
  readonly inputMapping: unknown;
  readonly inputPadMapping: unknown;
  readonly ants: unknown;
  readonly defenses: unknown;
  readonly statusEffects: unknown;
  readonly projectiles: unknown;
  readonly abilities: unknown;
  /** Un elemento por archivo de `levels/`. */
  readonly levels: unknown;
  readonly scenarios: unknown;
  readonly progression: unknown;
  readonly difficulty: unknown;
  readonly tutorial: unknown;
  readonly achievements: unknown;
  readonly animations: unknown;
  readonly assetsManifest: unknown;
}

/** Terreno que el juego da por existente (el tablero lo usa como relleno). */
export const DEFAULT_TERRAIN_ID = 'pasto';

export type ContentResult =
  | { readonly ok: true; readonly registry: ContentRegistry; readonly issues: readonly [] }
  | { readonly ok: false; readonly issues: readonly DataIssue[] };

/**
 * Valida (esquema + referencias cruzadas) y construye el registro. No lanza: devuelve todos los errores a la vez.
 * Pura: no lee disco. La herramienta `validate:data` y el arranque del juego le pasan el JSON.
 */
export function validateContent(raw: RawContent): ContentResult {
  const issues: DataIssue[] = [];

  const terrain = TerrainFileSchema.safeParse(raw.terrain);
  if (!terrain.success) issues.push(...zodIssues('terrain.json', terrain.error));

  const balance = BalanceSchema.safeParse(raw.balance);
  if (!balance.success) issues.push(...zodIssues('balance.json', balance.error));

  const actions = ActionsFileSchema.safeParse(raw.inputActions);
  if (!actions.success) issues.push(...zodIssues('input/input-actions.json', actions.error));

  const contexts = ContextsFileSchema.safeParse(raw.inputContexts);
  if (!contexts.success) issues.push(...zodIssues('input/input-contexts.json', contexts.error));

  const mapping = MappingFileSchema.safeParse(raw.inputMapping);
  if (!mapping.success) issues.push(...zodIssues('input/keyboard-mapping.json', mapping.error));

  const padMapping = MappingFileSchema.safeParse(raw.inputPadMapping);
  if (!padMapping.success) issues.push(...zodIssues('input/gamepad-mapping.json', padMapping.error));
  else {
    for (const [action, controls] of Object.entries(padMapping.data)) {
      if (actions.success && !actions.data.some((a) => a.id === action)) issues.push({ file: 'input/gamepad-mapping.json', path: action, code: 'unknown_ref', message: `la acción "${action}" no existe en input-actions.json` });
      for (const c of controls) if (!c.startsWith('Pad:')) issues.push({ file: 'input/gamepad-mapping.json', path: action, code: 'not_pad', message: `"${c}" no es un control de mando (Pad:*)` });
    }
  }

  const animations = AnimationsFileSchema.safeParse(raw.animations);
  if (!animations.success) issues.push(...zodIssues('animations.json', animations.error));
  else issues.push(...crossCheckAnimations(animations.data));

  const ants = AntsFileSchema.safeParse(raw.ants);
  if (!ants.success) issues.push(...zodIssues('ants.json', ants.error));
  else issues.push(...crossCheckAnts(ants.data, animations.success ? animations.data : null));

  const defenses = DefensesFileSchema.safeParse(raw.defenses);
  if (!defenses.success) issues.push(...zodIssues('defenses.json', defenses.error));
  else issues.push(...crossCheckDefenses(defenses.data, animations.success ? animations.data : null));

  const statusEffects = StatusFileSchema.safeParse(raw.statusEffects);
  if (!statusEffects.success) issues.push(...zodIssues('status-effects.json', statusEffects.error));
  else issues.push(...crossCheckStatus(statusEffects.data));

  const projectiles = ProjectilesFileSchema.safeParse(raw.projectiles);
  if (!projectiles.success) issues.push(...zodIssues('projectiles.json', projectiles.error));
  else issues.push(...crossCheckProjectiles(projectiles.data, statusEffects.success ? statusEffects.data : []));

  const abilities = AbilitiesFileSchema.safeParse(raw.abilities);
  if (!abilities.success) issues.push(...zodIssues('abilities.json', abilities.error));
  else issues.push(...crossCheckAbilities(abilities.data, new Set(statusEffects.success ? statusEffects.data.map((s) => s.id) : [])));

  const levels = LevelsFileSchema.safeParse(raw.levels);
  if (!levels.success) issues.push(...zodIssues('levels/*.json', levels.error));
  else if (ants.success && defenses.success && abilities.success) issues.push(...crossCheckLevels(levels.data, ants.data, defenses.data, abilities.data));

  const scenarios = ScenariosFileSchema.safeParse(raw.scenarios);
  if (!scenarios.success) issues.push(...zodIssues('scenarios.json', scenarios.error));
  else if (levels.success) issues.push(...crossCheckScenarios(levels.data, scenarios.data));

  const progression = ProgressionSchema.safeParse(raw.progression);
  if (!progression.success) issues.push(...zodIssues('progression.json', progression.error));
  else if (levels.success && defenses.success && abilities.success) issues.push(...crossCheckProgression(progression.data, levels.data, defenses.data, abilities.data));

  const tutorial = TutorialSchema.safeParse(raw.tutorial);
  if (!tutorial.success) issues.push(...zodIssues('tutorial.json', tutorial.error));
  else if (levels.success && defenses.success) issues.push(...crossCheckTutorial(tutorial.data, levels.data, defenses.data));

  const difficulty = DifficultyFileSchema.safeParse(raw.difficulty);
  if (!difficulty.success) issues.push(...zodIssues('difficulty.json', difficulty.error));
  else issues.push(...crossCheckDifficulty(difficulty.data));

  const achievements = AchievementsFileSchema.safeParse(raw.achievements);
  if (!achievements.success) issues.push(...zodIssues('achievements.json', achievements.error));
  else issues.push(...crossCheckAchievements(achievements.data));

  const assetsManifest = AssetsManifestSchema.safeParse(raw.assetsManifest);
  if (!assetsManifest.success) issues.push(...zodIssues('assets-manifest.json', assetsManifest.error));
  else issues.push(...crossCheckAssets(assetsManifest.data));

  if (terrain.success) {
    if (!terrain.data.some((t) => t.id === DEFAULT_TERRAIN_ID)) {
      issues.push({ file: 'terrain.json', path: '', code: 'missing_required', message: `falta el terreno base "${DEFAULT_TERRAIN_ID}"` });
    }
    terrain.data.forEach((t, i) => {
      if (t.wetVariant && !t.slow) {
        issues.push({ file: 'terrain.json', path: `[${i}].wetVariant`, code: 'inconsistent', message: `"${t.id}" tiene wetVariant pero no slow` });
      }
    });
  }

  if (actions.success && contexts.success) {
    const known = new Set(actions.data.map((a) => a.id));
    const unknownRef = (file: string, path: string, id: string): void => {
      issues.push({ file, path, code: 'unknown_ref', message: `la acción "${id}" no existe en input-actions.json` });
    };
    contexts.data.forEach((c, i) => {
      const f = 'input/input-contexts.json';
      c.accepts.forEach((a, j) => known.has(a) || unknownRef(f, `[${i}].accepts[${j}]`, a));
      c.passthrough.forEach((a, j) => known.has(a) || unknownRef(f, `[${i}].passthrough[${j}]`, a));
      for (const [from, to] of Object.entries(c.reinterpret)) {
        if (!known.has(from)) unknownRef(f, `[${i}].reinterpret.${from}`, from);
        if (!known.has(to)) unknownRef(f, `[${i}].reinterpret.${from}`, to);
        if (!c.accepts.includes(from)) {
          issues.push({ file: f, path: `[${i}].reinterpret.${from}`, code: 'inconsistent', message: `"${from}" se reinterpreta pero el contexto "${c.id}" no la acepta` });
        }
      }
    });
    if (mapping.success) {
      for (const action of Object.keys(mapping.data)) {
        if (!known.has(action)) unknownRef('input/keyboard-mapping.json', action, action);
      }
      for (const c of new InputConflictResolver().validateProfile(mapping.data, contexts.data)) {
        issues.push({
          file: 'input/keyboard-mapping.json',
          path: c.control,
          code: 'binding_conflict',
          message: `"${c.control}" está asignado a ${c.actions.join(' y ')}, y el contexto "${c.context}" acepta ambas`,
        });
      }
    }
  }

  if (!terrain.success || !balance.success || !actions.success || !contexts.success || !mapping.success || !padMapping.success || !animations.success || !ants.success || !defenses.success || !statusEffects.success || !projectiles.success || !abilities.success || !levels.success || !scenarios.success || !progression.success || !difficulty.success || !tutorial.success || !achievements.success || !assetsManifest.success || issues.length > 0) {
    return { ok: false, issues };
  }

  const registry = new ContentRegistry();
  registry.provide(CONTENT.terrain, terrain.data);
  registry.provide(CONTENT.balance, balance.data);
  registry.provide(CONTENT.inputActions, actions.data);
  registry.provide(CONTENT.inputContexts, contexts.data);
  registry.provide(CONTENT.inputMapping, mapping.data);
  registry.provide(CONTENT.inputPadMapping, padMapping.data);
  registry.provide(CONTENT.ants, ants.data);
  registry.provide(CONTENT.defenses, defenses.data);
  registry.provide(CONTENT.statusEffects, statusEffects.data);
  registry.provide(CONTENT.projectiles, projectiles.data);
  registry.provide(CONTENT.abilities, abilities.data);
  registry.provide(CONTENT.levels, levels.data);
  registry.provide(CONTENT.scenarios, scenarios.data);
  registry.provide(CONTENT.progression, progression.data);
  registry.provide(CONTENT.difficulty, difficulty.data);
  registry.provide(CONTENT.tutorial, tutorial.data);
  registry.provide(CONTENT.achievements, achievements.data);
  registry.provide(CONTENT.animations, animations.data);
  registry.provide(CONTENT.assetsManifest, assetsManifest.data);
  return { ok: true, registry, issues: [] };
}

/** Como validateContent, pero lanza ContentValidationError (para el arranque). */
export function loadContent(raw: RawContent): ContentRegistry {
  const result = validateContent(raw);
  if (!result.ok) throw new ContentValidationError(result.issues);
  return result.registry;
}
