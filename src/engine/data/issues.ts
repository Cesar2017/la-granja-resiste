import type { ZodError } from 'zod';
import { GameError } from '../core/errors';

/** Formato de error de validación (DATA_CONFIGURATION §1). */
export interface DataIssue {
  readonly file: string;
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

/** `['a', 3, 'b']` → `a[3].b` */
export function formatPath(path: ReadonlyArray<PropertyKey>): string {
  let out = '';
  for (const seg of path) {
    if (typeof seg === 'number') out += `[${seg}]`;
    else out += out === '' ? String(seg) : `.${String(seg)}`;
  }
  return out;
}

export function zodIssues(file: string, err: ZodError): DataIssue[] {
  return err.issues.map((i) => ({ file, path: formatPath(i.path), code: i.code, message: i.message }));
}

export function formatIssue(i: DataIssue): string {
  return `${i.file}${i.path ? ` › ${i.path}` : ''} [${i.code}] ${i.message}`;
}

export class ContentValidationError extends GameError {
  readonly issues: readonly DataIssue[];

  constructor(issues: readonly DataIssue[]) {
    super('data/invalid', `${issues.length} error(es) de validación de datos:\n${issues.map(formatIssue).join('\n')}`);
    this.name = 'ContentValidationError';
    this.issues = issues;
  }
}
