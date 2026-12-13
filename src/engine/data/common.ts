import { z } from 'zod';

/** Tipos comunes de los esquemas (DATA_CONFIGURATION §2). */
export const Id = z.string().regex(/^[a-z][a-z0-9_]*$/, 'debe ser snake_case sin tildes (a-z, 0-9, _)');
export const Tag = Id;
export const Seconds = z.number().nonnegative();
export const Cells = z.number().nonnegative();
export const Ratio = z.number().min(0).max(1);

/** Todo valor sin definir en el diseño lleva `provisional: true` (SKILL §7). */
export const Provisional = z.boolean().default(false);
