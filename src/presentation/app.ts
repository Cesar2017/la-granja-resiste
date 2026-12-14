import Phaser from 'phaser';
import { BASE_HEIGHT, BASE_WIDTH } from './projection/boardLayout';
import { BootScene } from './scenes/BootScene';
import { GalleryScene } from './scenes/GalleryScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { LoadingScene } from './scenes/LoadingScene';
import { LevelSelectionScene } from './scenes/LevelSelectionScene';
import { ControlsScene } from './scenes/ControlsScene';
import { SettingsScene } from './scenes/SettingsScene';
import { LoadoutScene } from './scenes/LoadoutScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { PauseScene } from './scenes/PauseScene';
import { PreloadScene } from './scenes/PreloadScene';
import { ResultsScene } from './scenes/ResultsScene';

/** Crea el juego de Phaser: lienzo 1280×720 escalado con FIT y centrado. */
export function createGame(parent: string): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: BASE_WIDTH,
    height: BASE_HEIGHT,
    backgroundColor: '#1d2b1a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    disableContextMenu: true,
    scene: [BootScene, PreloadScene, LoadingScene, MainMenuScene, LevelSelectionScene, SettingsScene, ControlsScene, LoadoutScene, GameScene, HudScene, PauseScene, ResultsScene, GalleryScene],
  });
}
