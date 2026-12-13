import type { ActionEvent, ActionMapping, ContextDef } from './types';

export interface BindingConflict {
  readonly control: string;
  readonly actions: readonly string[];
  readonly context: string;
}

/**
 * Evita las acciones duplicadas o indebidas antes de entregarlas:
 *  - un puntero que cayó sobre la UI no llega al tablero (regla 1);
 *  - la misma acción/fase no se entrega dos veces en un frame (p. ej. dos teclas asignadas a lo mismo).
 */
export class InputConflictResolver {
  resolve(events: readonly ActionEvent[]): ActionEvent[] {
    const seen = new Set<string>();
    const out: ActionEvent[] = [];
    for (const e of events) {
      if (e.blockedByUi) continue;
      const key = `${e.context}|${e.action}|${e.phase}|${e.pointerId ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(e);
    }
    return out;
  }

  /**
   * Un mismo control asignado a dos acciones que acepta el mismo contexto es un conflicto
   * (el jugador no podría saber cuál se dispara). Se usa al validar datos y al reasignar.
   */
  validateProfile(mapping: ActionMapping, contexts: readonly ContextDef[]): BindingConflict[] {
    const byControl = new Map<string, string[]>();
    for (const [action, controls] of Object.entries(mapping)) {
      for (const c of controls) {
        const list = byControl.get(c) ?? [];
        if (!list.includes(action)) list.push(action);
        byControl.set(c, list);
      }
    }
    const conflicts: BindingConflict[] = [];
    for (const [control, actions] of byControl) {
      if (actions.length < 2) continue;
      for (const ctx of contexts) {
        const accepted = actions.filter((a) => ctx.accepts.includes(a));
        if (accepted.length > 1) conflicts.push({ control, actions: accepted, context: ctx.id });
      }
    }
    return conflicts;
  }
}
