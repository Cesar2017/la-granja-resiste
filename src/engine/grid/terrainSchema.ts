import { z } from 'zod';
import { Id, Provisional, Ratio, Tag } from '../data/common';
import type { TerrainDef } from './Grid';

/** Esquema de `terrain.json` (DATA_CONFIGURATION §9). */
export const TerrainDefSchema = z.strictObject({
  id: Id,
  buildable: z.boolean(),
  walkable: z.boolean().default(true),
  allowedTags: z.array(Tag).optional(),
  slow: z.strictObject({ magnitude: Ratio, source: z.literal('terrain') }).optional(),
  /** Con lluvia el charco queda "lleno": más lento. */
  wetVariant: z.strictObject({ slowMagnitude: Ratio }).optional(),
  visual: z.string().min(1),
  provisional: Provisional,
});

export const TerrainFileSchema = z.array(TerrainDefSchema).min(1).superRefine((list, ctx) => {
  const seen = new Set<string>();
  list.forEach((t, i) => {
    if (seen.has(t.id)) ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `id duplicado: ${t.id}` });
    seen.add(t.id);
  });
});

export type TerrainDefData = z.infer<typeof TerrainDefSchema>;

// Comprobación en compilación: lo que produce el esquema sirve como TerrainDef del Grid.
const _compatible = (t: TerrainDefData): TerrainDef => t;
void _compatible;
