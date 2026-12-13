import { GameError } from '../../engine/core/errors';
import type { DefenseDef } from '../content/schemas/defenses';

/** Parámetro numérico obligatorio de `params` (los datos ya se validan al cargar; esto protege las pruebas y los datos propios). */
export function numberParam(def: DefenseDef, key: string): number {
  const v = def.params[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new GameError('defense/bad_param', `"${def.id}": falta el parámetro numérico "${key}"`, { id: def.id, key });
  return v;
}

export function stringParam(def: DefenseDef, key: string): string {
  const v = def.params[key];
  if (typeof v !== 'string' || v.length === 0) throw new GameError('defense/bad_param', `"${def.id}": falta el parámetro de texto "${key}"`, { id: def.id, key });
  return v;
}

export function optionalNumber(def: DefenseDef, key: string, fallback: number): number {
  const v = def.params[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function stringList(def: DefenseDef, key: string): readonly string[] {
  const v = def.params[key];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}
