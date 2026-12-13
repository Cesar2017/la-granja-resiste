import { z } from 'zod';
import type { DataIssue } from '../../../engine/data';

export const AssetEntrySchema = z.strictObject({
  key: z.string().min(1),
  type: z.enum(['image', 'atlas', 'audio', 'font', 'json']),
  url: z.string().min(1),
  /** Solo para `type: "atlas"`: ruta del JSON del atlas. */
  atlasJson: z.string().optional(),
});

/** `assets-manifest.json`: grupos de carga (`core`, `scenario:<id>`...). */
export const AssetsManifestSchema = z.strictObject({
  groups: z.record(z.string(), z.array(AssetEntrySchema)),
});

export type AssetEntry = z.infer<typeof AssetEntrySchema>;
export type AssetsManifest = z.infer<typeof AssetsManifestSchema>;

/** Claves únicas entre grupos; los atlas llevan atlasJson. */
export function crossCheckAssets(data: AssetsManifest, file = 'assets-manifest.json'): DataIssue[] {
  const issues: DataIssue[] = [];
  const seen = new Map<string, string>();
  for (const [group, entries] of Object.entries(data.groups)) {
    entries.forEach((e, i) => {
      const path = `groups.${group}[${i}]`;
      const previous = seen.get(e.key);
      if (previous !== undefined) {
        issues.push({ file, path, code: 'duplicate', message: `la clave "${e.key}" ya existe en el grupo "${previous}"` });
      } else {
        seen.set(e.key, group);
      }
      if (e.type === 'atlas' && !e.atlasJson) {
        issues.push({ file, path, code: 'missing_required', message: `el atlas "${e.key}" necesita atlasJson` });
      }
    });
  }
  return issues;
}
