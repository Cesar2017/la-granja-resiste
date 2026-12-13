import { InputConflictResolver, type BindingConflict } from './InputConflictResolver';
import type { ActionMapping, ContextDef } from './types';

export type RebindResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'unknown_action' | 'bad_slot' | 'bad_control' | 'duplicate'; readonly conflicts: readonly BindingConflict[] }
  | { readonly ok: false; readonly reason: 'conflict'; readonly conflicts: readonly BindingConflict[] };

/** Lo que se guarda: solo las acciones que el jugador cambió (lista completa de controles de esa acción). */
export type BindingsDelta = Readonly<Record<string, readonly string[]>>;

/**
 * Perfil de controles: valores por defecto + cambios del jugador (delta). Reasigna en vivo rechazando lo que dejaría a dos
 * acciones con el mismo control en un mismo contexto (`InputConflictResolver.validateProfile`). Puro: sin DOM ni Phaser.
 * El delta permite que una versión nueva añada acciones sin romper lo reasignado (INPUT_SYSTEM §10).
 */
export class ControlProfileManager {
  private readonly changes = new Map<string, readonly string[]>();

  constructor(
    private readonly defaults: ActionMapping,
    private readonly contexts: readonly ContextDef[],
    private readonly resolver: InputConflictResolver = new InputConflictResolver(),
  ) {}

  /** Asignaciones vigentes (por defecto + cambios). */
  get effective(): ActionMapping {
    const out: Record<string, readonly string[]> = { ...this.defaults };
    for (const [action, controls] of this.changes) out[action] = controls;
    return out;
  }

  /** Solo lo cambiado, listo para guardar. */
  get delta(): BindingsDelta {
    return Object.fromEntries(this.changes);
  }

  get isDefault(): boolean {
    return this.changes.size === 0;
  }

  /** Carga un delta guardado. Ignora lo que ya no existe o entra en conflicto (nunca lanza): un guardado viejo no rompe el juego. */
  load(delta: BindingsDelta): void {
    this.changes.clear();
    for (const [action, controls] of Object.entries(delta)) {
      const base = this.defaults[action];
      if (!base || controls.length !== base.length) continue;
      const candidate = { ...this.effective, [action]: controls };
      if (this.resolver.validateProfile(candidate, this.contexts).length > 0) continue;
      if (!sameList(controls, base)) this.changes.set(action, [...controls]);
    }
  }

  /** Cambia el control de la posición `slot` de una acción. Si choca con otra acción en un contexto, no se aplica. */
  rebind(action: string, slot: number, control: string): RebindResult {
    const base = this.effective[action];
    if (!base) return { ok: false, reason: 'unknown_action', conflicts: [] };
    if (!Number.isInteger(slot) || slot < 0 || slot >= base.length) return { ok: false, reason: 'bad_slot', conflicts: [] };
    if (!control.includes(':')) return { ok: false, reason: 'bad_control', conflicts: [] };
    if (base.some((c, i) => i !== slot && c === control)) return { ok: false, reason: 'duplicate', conflicts: [] };
    const next = base.map((c, i) => (i === slot ? control : c));
    const conflicts = this.resolver.validateProfile({ ...this.effective, [action]: next }, this.contexts);
    if (conflicts.length > 0) return { ok: false, reason: 'conflict', conflicts };
    this.set(action, next);
    return { ok: true };
  }

  /** Devuelve una acción a sus valores por defecto. */
  reset(action: string): void {
    this.changes.delete(action);
  }

  resetAll(): void {
    this.changes.clear();
  }

  /** Otra acción que ya usa ese control en algún contexto en que ambas valen (para avisar al jugador). */
  conflictWith(action: string, control: string): string | null {
    for (const [other, controls] of Object.entries(this.effective)) {
      if (other === action || !controls.includes(control)) continue;
      if (this.contexts.some((c) => c.accepts.includes(action) && c.accepts.includes(other))) return other;
    }
    return null;
  }

  private set(action: string, controls: readonly string[]): void {
    const base = this.defaults[action];
    if (base && sameList(controls, base)) this.changes.delete(action);
    else this.changes.set(action, controls);
  }
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
