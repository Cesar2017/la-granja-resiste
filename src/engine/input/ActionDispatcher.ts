import type { ActionEvent } from './types';

/** Devuelve `false` para declinar (se prueba el siguiente manejador); cualquier otra cosa consume la acción. */
export type ActionHandler = (e: ActionEvent) => boolean | void;

/** Entrega cada acción al primer manejador registrado para su contexto que la consuma. */
export class ActionDispatcher {
  private readonly handlers = new Map<string, ActionHandler[]>();

  on(context: string, action: string, handler: ActionHandler): () => void {
    const key = keyOf(context, action);
    const list = this.handlers.get(key) ?? [];
    list.push(handler);
    this.handlers.set(key, list);
    return () => {
      const current = this.handlers.get(key);
      if (current) this.handlers.set(key, current.filter((h) => h !== handler));
    };
  }

  /** Devuelve true si algún manejador la consumió. */
  dispatch(e: ActionEvent): boolean {
    const list = this.handlers.get(keyOf(e.context, e.action));
    if (!list) return false;
    for (const h of [...list]) {
      if (h(e) !== false) return true;
    }
    return false;
  }

  clear(): void {
    this.handlers.clear();
  }
}

const keyOf = (context: string, action: string): string => `${context}/${action}`;
