import { z } from 'zod';
import { Id, Provisional, Seconds } from '../../../engine/data/common';
import type { DataIssue } from '../../../engine/data';
import { DAMAGE_TYPES, type StatusDefData } from './statusEffects';

/** Esquema de `projectiles.json` (SYSTEMS_SPECIFICATION §10). */
export const ProjectileDefSchema = z.strictObject({
  id: Id,
  trajectory: z.enum(['linear', 'parabolic', 'lane_homing']),
  /** Casillas por segundo. */
  speed: z.number().positive(),
  damage: z.number().positive(),
  type: z.enum(DAMAGE_TYPES),
  delivery: z.enum(['frontal', 'arc', 'area', 'melee', 'global']),
  pierce: z.number().int().nonnegative().default(0),
  aoe: z.strictObject({ radius: z.number().positive(), falloff: z.number().min(0).max(1) }).optional(),
  canHitAir: z.boolean().default(false),
  /** Solo golpea hormigas aladas (la púa antiaérea del cactus): las terrestres la dejan pasar. */
  onlyAir: z.boolean().default(false),
  /** Lo disparan las hormigas (van hacia el granero) y golpean a la primera defensa que cruzan (ácida). */
  targetsDefenses: z.boolean().default(false),
  /** Multiplicador del daño por etiqueta del objetivo (la ácida hace ×3 a `inflamable`). */
  multipliersVsTags: z.record(z.string(), z.number()).default({}),
  onHit: z.array(z.strictObject({ id: Id, duration: Seconds, value: z.number().optional() })).default([]),
  maxLifetime: z.number().positive(),
  arcHeight: z.number().nonnegative().default(0),
  /** Color de la vista (hasta que haya sprite propio: no se inventan). */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ffffff'),
  /** Sprite propio del proyectil (atlas + fotograma). Si falta se dibuja un círculo del color. */
  visual: z
    .strictObject({
      atlas: z.string(),
      frame: z.string(),
      scale: z.number().positive().default(0.4),
      /** Fotogramas de vuelo (si faltan, se usa `frame` fijo) y su ritmo. */
      frames: z.array(z.string()).min(1).optional(),
      fps: z.number().positive().default(12),
      /** Fotogramas del impacto, que se reproducen una vez donde pega. */
      impact: z.array(z.string()).min(1).optional(),
      /** Si es true, el sprite se gira hacia donde avanza (necesario para los disparos que suben en diagonal). */
      rotate: z.boolean().default(false),
      /** Hacia dónde apunta el arte original, en grados (0 = derecha, -90 = arriba). */
      artAngle: z.number().default(0),
      /** Sube en pantalla hasta `rise` px durante las primeras `riseCells` casillas de vuelo (el disparo al aire sale de la boca hacia arriba). */
      rise: z.number().nonnegative().default(0),
      riseCells: z.number().positive().default(2),
    })
    .optional(),
  provisional: Provisional,
});

export const ProjectilesFileSchema = z.array(ProjectileDefSchema).min(1);
export type ProjectileDef = z.infer<typeof ProjectileDefSchema>;

export function crossCheckProjectiles(defs: readonly ProjectileDef[], status: readonly StatusDefData[], file = 'projectiles.json'): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Set<string>();
  const statusIds = new Set(status.map((s) => s.id));
  defs.forEach((d, i) => {
    if (seen.has(d.id)) issues.push({ file, path: `[${i}].id`, code: 'duplicate', message: `el id "${d.id}" está repetido` });
    seen.add(d.id);
    if (d.trajectory === 'parabolic' && !d.aoe) issues.push({ file, path: `[${i}].aoe`, code: 'missing_required', message: `"${d.id}" es parabólico y necesita aoe (impacta al aterrizar)` });
    d.onHit.forEach((h, j) => {
      if (!statusIds.has(h.id)) issues.push({ file, path: `[${i}].onHit[${j}].id`, code: 'unknown_ref', message: `el estado "${h.id}" no existe en status-effects.json` });
    });
  });
  return issues;
}
