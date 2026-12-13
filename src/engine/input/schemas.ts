import { z } from 'zod';
import type { ActionDef, ContextDef } from './types';

/** `SELECT`, `GRID_UP`… */
export const ActionId = z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'debe ser MAYUSCULAS_CON_GUION_BAJO');
/** `MainMenu`, `ObjectPlacement`… */
export const ContextId = z.string().regex(/^[A-Z][A-Za-z0-9]*$/, 'debe ser PascalCase');
/** `Key:KeyP`, `Mouse:Left`, `Gesture:Tap`, `Shift+Mouse:Left` */
export const ControlId = z.string().regex(/^((Shift|Ctrl|Alt)\+)*(Key|Mouse|Pad|Gesture):[A-Za-z0-9]+$/, 'control inválido (ej. Key:KeyP, Shift+Mouse:Left)');

/** `input-actions.json` (DATA_CONFIGURATION §12). */
export const ActionDefSchema = z.strictObject({
  id: ActionId,
  kind: z.enum(['button', 'axis1d', 'axis2d', 'pointer']),
  repeatable: z.boolean().default(false),
  description: z.string().min(1),
});
export const ActionsFileSchema = z.array(ActionDefSchema).min(1).superRefine(uniqueIds);

/** `input-contexts.json`. */
export const ContextDefSchema = z.strictObject({
  id: ContextId,
  modal: z.boolean(),
  accepts: z.array(ActionId),
  passthrough: z.array(ActionId).default([]),
  reinterpret: z.record(ActionId, ActionId).default({}),
});
export const ContextsFileSchema = z.array(ContextDefSchema).min(1).superRefine(uniqueIds);

/** `keyboard-mapping.json`: acción → controles. Incluye ratón y gestos táctiles hasta que existan sus archivos propios (Fase 11). */
export const MappingFileSchema = z.record(ActionId, z.array(ControlId).min(1));

function uniqueIds(list: ReadonlyArray<{ id: string }>, ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  list.forEach((d, i) => {
    if (seen.has(d.id)) ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `id duplicado: ${d.id}` });
    seen.add(d.id);
  });
}

// Comprobación en compilación: lo que producen los esquemas sirve como ActionDef / ContextDef.
const _a = (d: z.infer<typeof ActionDefSchema>): ActionDef => d;
const _c = (d: z.infer<typeof ContextDefSchema>): ContextDef => d;
void _a;
void _c;
