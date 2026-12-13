import { ActionDispatcher } from './ActionDispatcher';
import { ActionMapper } from './ActionMapper';
import { ControlProfileManager } from './ControlProfileManager';
import { InputConflictResolver } from './InputConflictResolver';
import { InputContextStack } from './InputContextStack';
import { UniversalInputManager } from './UniversalInputManager';
import type { ActionDef, ActionMapping, ContextDef } from './types';

export interface InputSystem {
  readonly manager: UniversalInputManager;
  readonly stack: InputContextStack;
  readonly dispatcher: ActionDispatcher;
  readonly resolver: InputConflictResolver;
  /** Controles asignados (sin modificadores), para que los adaptadores sepan cuáles capturar. */
  readonly boundControls: ReadonlySet<string>;
  /** Asignaciones por defecto + las del jugador; tras cambiarlas, `applyProfile()` las pone en marcha. */
  readonly profile: ControlProfileManager;
  applyProfile(now: number): void;
}

/** Ensambla el sistema de entrada a partir de datos ya validados. No toca el DOM ni Phaser. */
export function createInputSystem(actions: readonly ActionDef[], contexts: readonly ContextDef[], mapping: ActionMapping): InputSystem {
  const stack = new InputContextStack(contexts);
  const mapper = new ActionMapper(actions, mapping, stack);
  const resolver = new InputConflictResolver();
  const dispatcher = new ActionDispatcher();
  const manager = new UniversalInputManager(mapper, resolver, dispatcher, stack);
  const profile = new ControlProfileManager(mapping, contexts, resolver);
  const boundControls = new Set<string>();
  const refreshBound = (): void => {
    boundControls.clear();
    for (const controls of Object.values(profile.effective)) for (const c of controls) boundControls.add(c.split('+').pop() ?? c);
  };
  refreshBound();
  return {
    manager,
    stack,
    dispatcher,
    resolver,
    boundControls,
    profile,
    applyProfile: (now: number): void => {
      mapper.setMapping(profile.effective, now);
      refreshBound();
    },
  };
}
