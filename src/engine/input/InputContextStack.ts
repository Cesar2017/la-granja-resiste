import { GameError } from '../core/errors';
import type { ContextDef } from './types';

export type ContextChange = { readonly type: 'push' | 'pop' | 'reset'; readonly def?: ContextDef };

export interface RoutedAction {
  readonly context: string;
  readonly action: string;
}

/**
 * Pila de contextos de entrada (MainMenu, Gameplay, Pause…).
 * Cada contexto consume las acciones que declara en `accepts`. Si no la acepta:
 *  - modal: la bloquea, salvo que esté en `passthrough` (entonces baja al siguiente);
 *  - no modal: baja al siguiente.
 */
export class InputContextStack {
  private readonly defs = new Map<string, ContextDef>();
  private stack: ContextDef[] = [];
  private readonly listeners = new Set<(c: ContextChange) => void>();

  constructor(defs: readonly ContextDef[]) {
    for (const d of defs) this.defs.set(d.id, d);
  }

  get top(): ContextDef | undefined {
    return this.stack[this.stack.length - 1];
  }

  get ids(): string[] {
    return this.stack.map((c) => c.id);
  }

  isActive(id: string): boolean {
    return this.stack.some((c) => c.id === id);
  }

  push(id: string): void {
    const def = this.defs.get(id);
    if (!def) throw new GameError('input/unknown_context', `Contexto de entrada desconocido: ${id}`);
    if (this.top?.id === id) return; // idempotente: no se apila dos veces seguidas
    this.stack.push(def);
    this.emit({ type: 'push', def });
  }

  /** Quita la ocurrencia más alta de `id`. Devuelve false si no estaba. */
  pop(id: string): boolean {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (this.stack[i]?.id === id) {
        const [def] = this.stack.splice(i, 1);
        this.emit({ type: 'pop', ...(def ? { def } : {}) });
        return true;
      }
    }
    return false;
  }

  /** Sustituye toda la pila (al cambiar de escena): retira contextos huérfanos. */
  reset(ids: readonly string[]): void {
    const next = ids.map((id) => {
      const def = this.defs.get(id);
      if (!def) throw new GameError('input/unknown_context', `Contexto de entrada desconocido: ${id}`);
      return def;
    });
    this.stack = next;
    this.emit({ type: 'reset' });
  }

  /** ¿Quién consume esta acción? `null` si nadie (la entrada se descarta). */
  route(action: string): RoutedAction | null {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const ctx = this.stack[i];
      if (!ctx) continue;
      if (ctx.accepts.includes(action)) return { context: ctx.id, action: ctx.reinterpret[action] ?? action };
      if (ctx.modal && !ctx.passthrough.includes(action)) return null;
    }
    return null;
  }

  onChange(fn: (c: ContextChange) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(c: ContextChange): void {
    for (const fn of [...this.listeners]) fn(c);
  }
}
