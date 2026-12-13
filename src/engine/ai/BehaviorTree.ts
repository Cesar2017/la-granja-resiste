/**
 * Árbol de comportamiento mínimo (SYSTEMS_SPECIFICATION §6, ADR-044): solo `Selector`, `Sequence`, `Condition` y
 * `Action`. Lo usa únicamente la Reina; el resto de hormigas usan la máquina de estados. Es reactivo: cada `tick`
 * vuelve a evaluar desde la raíz, y los nodos no guardan estado (el estado vive en el contexto). Sin RNG ni tiempo real.
 */
export type BtStatus = 'success' | 'failure' | 'running';

export interface BtNode<Ctx> {
  tick(ctx: Ctx, dt: number): BtStatus;
}

/** Éxito si la condición se cumple, fallo si no. */
export function condition<Ctx>(test: (ctx: Ctx) => boolean): BtNode<Ctx> {
  return { tick: (ctx) => (test(ctx) ? 'success' : 'failure') };
}

/** Ejecuta `run`; si no devuelve estado, cuenta como éxito. */
export function action<Ctx>(run: (ctx: Ctx, dt: number) => BtStatus | void): BtNode<Ctx> {
  return { tick: (ctx, dt) => run(ctx, dt) ?? 'success' };
}

/** Prueba los hijos en orden y devuelve el primero que no falle (éxito o en curso). Falla si todos fallan. */
export function selector<Ctx>(...children: readonly BtNode<Ctx>[]): BtNode<Ctx> {
  return {
    tick(ctx, dt) {
      for (const child of children) {
        const status = child.tick(ctx, dt);
        if (status !== 'failure') return status;
      }
      return 'failure';
    },
  };
}

/** Ejecuta los hijos en orden y se detiene en el primero que no tenga éxito. Tiene éxito si todos lo tienen. */
export function sequence<Ctx>(...children: readonly BtNode<Ctx>[]): BtNode<Ctx> {
  return {
    tick(ctx, dt) {
      for (const child of children) {
        const status = child.tick(ctx, dt);
        if (status !== 'success') return status;
      }
      return 'success';
    },
  };
}
