import { z } from 'zod';
import { Id, Ratio } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';

/** Presets de títere (ADR-024). La tabla que los implementa vive en presentation/animation/presets.ts. */
export const PRESET_IDS = ['bob_tilt', 'lunge', 'breathe', 'shake', 'float', 'topple', 'peck', 'recoil', 'pulse'] as const;
export type PresetId = (typeof PRESET_IDS)[number];

/** Clip procedural sobre un fotograma estático (v1). */
export const ProceduralClipSchema = z.strictObject({
  type: z.literal('procedural'),
  preset: z.enum(PRESET_IDS),
  params: z.record(z.string(), z.number()).default({}),
  /** Si es true, quien reproduce el clip ajusta el ritmo con la velocidad de movimiento. */
  speedFollowsMovement: z.boolean().default(false),
});

/** Clip de fotogramas: soportado por el esquema para hojas animadas futuras (SPRITE_ANALYSIS §6). */
export const FramesClipSchema = z.strictObject({
  type: z.literal('frames'),
  /** Atlas de los fotogramas; si falta se usa el del personaje. */
  atlas: z.string().optional(),
  frames: z.union([
    z.strictObject({
      prefix: z.string(),
      start: z.number().int(),
      end: z.number().int(),
      zeroPad: z.number().int().default(2),
    }),
    z.array(z.string()).min(1),
  ]),
  fps: z.number().positive(),
  repeat: z.number().int().default(-1),
  yoyo: z.boolean().default(false),
});

export const ClipSchema = z.discriminatedUnion('type', [ProceduralClipSchema, FramesClipSchema]);

export const CharacterAnimSchema = z.strictObject({
  atlas: z.string(),
  /** Fotograma base, p. ej. "ant/obrera". */
  frame: z.string(),
  facing: z.enum(['left', 'right']),
  /** Escala en el tablero si no es la estándar (0,6): los fotogramas de las plantas son más grandes que los de la hoja base. */
  boardScale: z.number().positive().optional(),
  /** Desgaste por vida restante: de más sano a más gastado, `below` = fracción de vida (0–1) y `state` el estado que sustituye al reposo. */
  wear: z.array(z.strictObject({ below: Ratio, state: z.string() })).default([]),
  /** Si falta, la vista usa el pivote que trae el atlas para ese fotograma. */
  pivot: z.tuple([Ratio, Ratio]).optional(),
  clips: z.record(Id, ClipSchema),
  fallback: Id,
});

export const StateClipsSchema = z.strictObject({
  character: Id,
  stateClips: z.record(z.string(), Id),
});

export const AnimationsFileSchema = z.strictObject({
  characters: z.record(Id, CharacterAnimSchema),
  /** Por id de entidad lógica (hormiga o defensa): estado → clip. */
  stateClips: z.record(Id, StateClipsSchema),
});

export type ProceduralClip = z.infer<typeof ProceduralClipSchema>;
export type FramesClip = z.infer<typeof FramesClipSchema>;
export type Clip = z.infer<typeof ClipSchema>;
export type CharacterAnim = z.infer<typeof CharacterAnimSchema>;
export type StateClips = z.infer<typeof StateClipsSchema>;
export type AnimationsFile = z.infer<typeof AnimationsFileSchema>;


/** Nombres de los fotogramas de un clip `frames` (prefijo + índice con ceros, o lista explícita). */
export function frameNamesOf(clip: FramesClip): string[] {
  if (Array.isArray(clip.frames)) return clip.frames;
  const { prefix, start, end, zeroPad } = clip.frames;
  const names: string[] = [];
  const step = start <= end ? 1 : -1;
  for (let i = start; step > 0 ? i <= end : i >= end; i += step) names.push(`${prefix}${String(i).padStart(zeroPad, '0')}`);
  return names;
}

/** Referencias cruzadas internas de animations.json (la comprobación contra el atlas la hace validate:data). */
export function crossCheckAnimations(data: AnimationsFile, file = 'animations.json'): DataIssue[] {
  const issues: DataIssue[] = [];
  for (const [charId, c] of Object.entries(data.characters)) {
    if (!(c.fallback in c.clips)) {
      issues.push({ file, path: `characters.${charId}.fallback`, code: 'unknown_ref', message: `el clip "${c.fallback}" no existe en "${charId}"` });
    }
  }
  for (const [entityId, sc] of Object.entries(data.stateClips)) {
    const character = data.characters[sc.character];
    if (!character) {
      issues.push({ file, path: `stateClips.${entityId}.character`, code: 'unknown_ref', message: `el personaje "${sc.character}" no existe` });
      continue;
    }
    for (const [state, clip] of Object.entries(sc.stateClips)) {
      if (!(clip in character.clips)) {
        issues.push({
          file,
          path: `stateClips.${entityId}.stateClips.${state}`,
          code: 'unknown_ref',
          message: `el clip "${clip}" no existe en el personaje "${sc.character}"`,
        });
      }
    }
  }
  return issues;
}

export interface AtlasCheck {
  /** Errores: referencias a atlas o fotogramas que no existen. */
  readonly issues: DataIssue[];
  /** Avisos: fotogramas de un atlas que ningún personaje referencia, por atlas. */
  readonly unused: Readonly<Record<string, readonly string[]>>;
}

/**
 * Comprueba `animations.json` contra los fotogramas reales de los atlas generados (`validate:data` los lee del disco).
 * `atlases`: clave del atlas → nombres de fotograma. Pura: no toca el disco.
 */
export function crossCheckAnimationsAtlas(
  data: AnimationsFile,
  atlases: Readonly<Record<string, readonly string[]>>,
  file = 'animations.json',
): AtlasCheck {
  const issues: DataIssue[] = [];
  const used = new Map<string, Set<string>>();
  const markUsed = (atlas: string, frame: string): void => {
    let set = used.get(atlas);
    if (!set) used.set(atlas, (set = new Set()));
    set.add(frame);
  };
  const require = (path: string, atlas: string, frame: string): void => {
    const frames = atlases[atlas];
    if (!frames) {
      issues.push({ file, path, code: 'unknown_ref', message: `el atlas "${atlas}" no está en assets-manifest.json` });
    } else if (!frames.includes(frame)) {
      issues.push({ file, path, code: 'unknown_ref', message: `el fotograma "${frame}" no existe en el atlas "${atlas}"` });
    } else {
      markUsed(atlas, frame);
    }
  };

  for (const [charId, c] of Object.entries(data.characters)) {
    require(`characters.${charId}.frame`, c.atlas, c.frame);
    for (const [clipId, clip] of Object.entries(c.clips)) {
      if (clip.type !== 'frames') continue;
      const atlas = clip.atlas ?? c.atlas;
      const names = frameNamesOf(clip);
      if (names.length === 0) issues.push({ file, path: `characters.${charId}.clips.${clipId}`, code: 'inconsistent', message: 'el clip no tiene fotogramas' });
      names.forEach((n) => require(`characters.${charId}.clips.${clipId}`, atlas, n));
    }
  }

  const unused: Record<string, string[]> = {};
  for (const [atlas, frames] of Object.entries(atlases)) {
    const set = used.get(atlas);
    const missing = frames.filter((f) => !set?.has(f));
    if (missing.length > 0) unused[atlas] = missing;
  }
  return { issues, unused };
}
