import type Phaser from 'phaser';
import type { ContentRegistry } from '../engine/data/ContentRegistry';
import { createServiceKey } from '../engine/core/ServiceRegistry';
import type { GameCore } from '../engine/core/GameCore';
import type { InputSystem } from '../engine/input';
import type { SettingsStore } from '../engine/save';
import type { Settings } from '../game/settings';
import type { ProgressService } from '../game/progression/ProgressService';
import type { AnimationRegistry } from './animation/AnimationRegistry';
import { UiBlocker } from './ui/UiBlocker';

export const CONTENT_SERVICE = createServiceKey<ContentRegistry>('content');
export const UI_BLOCKER_SERVICE = createServiceKey<UiBlocker>('uiBlocker');
export const INPUT_SERVICE = createServiceKey<InputSystem>('input');
export const ANIMATION_SERVICE = createServiceKey<AnimationRegistry>('animations');
export const SETTINGS_SERVICE = createServiceKey<SettingsStore<Settings>>('settings');
export const PROGRESS_SERVICE = createServiceKey<ProgressService>('progress');

const CORE_REGISTRY_KEY = 'core';

/** Boot guarda el GameCore en el registro de Phaser; el resto de escenas lo recupera aquí. */
export function setCore(game: Phaser.Game, core: GameCore): void {
  game.registry.set(CORE_REGISTRY_KEY, core);
  core.services.register(UI_BLOCKER_SERVICE, new UiBlocker());
}

export function getCore(scene: Phaser.Scene): GameCore {
  return scene.registry.get(CORE_REGISTRY_KEY) as GameCore;
}

export function getContent(scene: Phaser.Scene): ContentRegistry {
  return getCore(scene).services.get(CONTENT_SERVICE);
}

export function getUiBlocker(scene: Phaser.Scene): UiBlocker {
  return getCore(scene).services.get(UI_BLOCKER_SERVICE);
}

export function getAnimations(scene: Phaser.Scene): AnimationRegistry {
  return getCore(scene).services.get(ANIMATION_SERVICE);
}

export function getInput(scene: Phaser.Scene): InputSystem {
  return getCore(scene).services.get(INPUT_SERVICE);
}

/** Depuración disponible: build de desarrollo o `?debug=1` (SYSTEMS_SPECIFICATION §25). */
export function isDebugAvailable(): boolean {
  return import.meta.env.DEV || new URLSearchParams(window.location.search).get('debug') === '1';
}

/** Ganchos para pruebas E2E: solo con `?test=1`. */
export function isTestMode(): boolean {
  return new URLSearchParams(window.location.search).get('test') === '1';
}
