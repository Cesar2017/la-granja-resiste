import Phaser from 'phaser';
import { colorMatrixFor, scaleFontSize, textScaleFactor } from '../engine/input';
import type { SettingsStore } from '../engine/save';
import type { Settings } from '../game/settings';

let textPatched = false;

/**
 * Aplica los ajustes de accesibilidad visual a todo el juego (se instala una vez, cuando los ajustes ya están cargados):
 * - Tamaño del texto: cada `scene.add.text(...)` con `fontSize` en el estilo se agranda por el factor elegido.
 *   Se lee al crear el texto, así que al cambiarlo hay que reiniciar la escena (lo hace SettingsScene).
 * - Daltonismo: una matriz de color sobre cada cámara de cada escena (solo WebGL; en Canvas no hay filtros y se ignora).
 */
export function installAccessibility(game: Phaser.Game, store: SettingsStore<Settings>): void {
  patchTextFactory(store);
  const scenes = game.scene.getScenes(false);
  for (const scene of scenes) {
    scene.events.on(Phaser.Scenes.Events.CREATE, () => applyColorblind(scene, store.current.accessibility.colorblind));
  }
}

/** Reaplica el filtro de daltonismo a todas las escenas activas (al cambiarlo en Ajustes). */
export function reapplyColorblind(game: Phaser.Game, store: SettingsStore<Settings>): void {
  for (const scene of game.scene.getScenes(true)) applyColorblind(scene, store.current.accessibility.colorblind);
}

/** Cuántas cámaras tienen el filtro activo (pruebas de navegador). */
export function colorblindCameraCount(game: Phaser.Game): number {
  let n = 0;
  for (const scene of game.scene.getScenes(true)) for (const cam of scene.cameras.cameras) if (cam.postPipelines.length > 0) n++;
  return n;
}

function applyColorblind(scene: Phaser.Scene, mode: Settings['accessibility']['colorblind']): void {
  if (scene.sys.game.renderer.type !== Phaser.WEBGL) return;
  const matrix = colorMatrixFor(mode);
  for (const cam of scene.cameras.cameras) {
    if (!cam.postFX) continue;
    cam.postFX.clear();
    if (matrix) cam.postFX.addColorMatrix().set([...matrix]);
  }
}

function patchTextFactory(store: SettingsStore<Settings>): void {
  if (textPatched) return;
  textPatched = true;
  const proto = Phaser.GameObjects.GameObjectFactory.prototype;
  const original = proto.text;
  proto.text = function patchedText(this: Phaser.GameObjects.GameObjectFactory, x: number, y: number, text: string | string[], style?: Phaser.Types.GameObjects.Text.TextStyle): Phaser.GameObjects.Text {
    const factor = textScaleFactor(store.current.accessibility.textScale);
    if (factor === 1 || !style || style.fontSize === undefined) return original.call(this, x, y, text, style);
    return original.call(this, x, y, text, { ...style, fontSize: scaleFontSize(style.fontSize, factor) });
  };
}
