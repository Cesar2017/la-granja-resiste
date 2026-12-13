/**
 * Valida todos los JSON de src/data (esquemas + referencias cruzadas).
 *   npm run validate:data              → falla (exit 1) si hay errores
 *   npm run validate:data -- --report  → además lista los valores provisionales
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { collectProvisionals, formatIssue } from '../../src/engine/data';
import { CONTENT, validateContent, type RawContent } from '../../src/game/content/loadContent';
import { crossCheckAnimationsAtlas } from '../../src/game/content/schemas/animations';
import type { DataIssue } from '../../src/engine/data';
import type { AnimationsFile } from '../../src/game/content/schemas/animations';
import type { AssetsManifest } from '../../src/game/content/schemas/assetsManifest';

const DATA_DIR = join(process.cwd(), 'src', 'data');

// Archivo → clave de RawContent. Cada fase añade aquí los suyos.
const FILES: ReadonlyArray<readonly [file: string, key: keyof RawContent]> = [
  ['terrain.json', 'terrain'],
  ['balance.json', 'balance'],
  ['input/input-actions.json', 'inputActions'],
  ['input/input-contexts.json', 'inputContexts'],
  ['input/keyboard-mapping.json', 'inputMapping'],
  ['input/gamepad-mapping.json', 'inputPadMapping'],
  ['ants.json', 'ants'],
  ['defenses.json', 'defenses'],
  ['status-effects.json', 'statusEffects'],
  ['projectiles.json', 'projectiles'],
  ['abilities.json', 'abilities'],
  ['scenarios.json', 'scenarios'],
  ['progression.json', 'progression'],
  ['difficulty.json', 'difficulty'],
  ['tutorial.json', 'tutorial'],
  ['achievements.json', 'achievements'],
  ['animations.json', 'animations'],
  ['assets-manifest.json', 'assetsManifest'],
];

const BOM = String.fromCharCode(0xfeff);
const stripBom = (text: string): string => (text.startsWith(BOM) ? text.slice(1) : text);

const PUBLIC_DIR = join(process.cwd(), 'public');

/** Lee los JSON de los atlas del grupo `core` y valida `animations.json` contra sus fotogramas. */
function checkAtlases(manifest: AssetsManifest, animations: AnimationsFile): ReturnType<typeof crossCheckAnimationsAtlas> {
  const issues: DataIssue[] = [];
  const atlases: Record<string, string[]> = {};
  for (const [group, entries] of Object.entries(manifest.groups)) {
    entries.forEach((e, i) => {
      const path = `groups.${group}[${i}]`;
      for (const url of [e.url, ...(e.atlasJson ? [e.atlasJson] : [])]) {
        if (!existsSync(join(PUBLIC_DIR, url))) {
          issues.push({ file: 'assets-manifest.json', path, code: 'missing_file', message: `no existe public/${url} (¿falta ejecutar npm run sprites:extract?)` });
        }
      }
      if (e.type === 'atlas' && e.atlasJson && existsSync(join(PUBLIC_DIR, e.atlasJson))) {
        const json = JSON.parse(stripBom(readFileSync(join(PUBLIC_DIR, e.atlasJson), 'utf8'))) as { frames?: Record<string, unknown> };
        atlases[e.key] = Object.keys(json.frames ?? {});
      }
    });
  }
  const check = crossCheckAnimationsAtlas(animations, atlases);
  return { issues: [...issues, ...check.issues], unused: check.unused };
}

function main(): number {
  const raw: Record<string, unknown> = {};
  const readErrors: string[] = [];

  for (const [file, key] of FILES) {
    try {
      // Se quita el BOM que algunos editores de Windows añaden.
      raw[key] = JSON.parse(stripBom(readFileSync(join(DATA_DIR, file), 'utf8'))) as unknown;
    } catch (err) {
      readErrors.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (readErrors.length > 0) {
    console.error('No se pudieron leer los datos:\n' + readErrors.map((e) => `  ✗ ${e}`).join('\n'));
    return 1;
  }

  // Un JSON por nivel: se leen todos los de `levels/`.
  const levelFiles = readdirSync(join(DATA_DIR, 'levels')).filter((f) => f.endsWith('.json')).sort();
  raw.levels = levelFiles.map((f) => JSON.parse(stripBom(readFileSync(join(DATA_DIR, 'levels', f), 'utf8'))) as unknown);

  const result = validateContent(raw as unknown as RawContent);
  if (!result.ok) {
    console.error(`✗ ${result.issues.length} error(es) de validación:`);
    for (const issue of result.issues) console.error(`  ${formatIssue(issue)}`);
    return 1;
  }

  // Referencias cruzadas con los atlas generados (la parte de Node: lee el disco).
  const atlasIssues = checkAtlases(result.registry.get(CONTENT.assetsManifest), result.registry.get(CONTENT.animations));
  if (atlasIssues.issues.length > 0) {
    console.error(`✗ ${atlasIssues.issues.length} error(es) contra los atlas:`);
    for (const issue of atlasIssues.issues) console.error(`  ${formatIssue(issue)}`);
    return 1;
  }

  console.log(`✓ Datos válidos (${[...FILES.map(([f]) => f), ...levelFiles.map((f) => `levels/${f}`)].join(', ')})`);

  for (const [atlas, frames] of Object.entries(atlasIssues.unused)) {
    console.warn(`⚠ ${frames.length} fotograma(s) de "${atlas}" sin referenciar en animations.json: ${frames.slice(0, 6).join(', ')}${frames.length > 6 ? '…' : ''}`);
  }

  if (process.argv.includes('--report')) {
    const entries = FILES.flatMap(([file, key]) => collectProvisionals(file, raw[key]));
    console.log(`\nValores provisionales: ${entries.length}`);
    for (const e of entries) console.log(`  · ${e.file}${e.path ? ` › ${e.path}` : ' (raíz)'}`);
  }
  return 0;
}

process.exit(main());
