import Phaser from 'phaser';
import { CONTEXTS } from '../../game/input/farm-actions';
import { getInput, isDebugAvailable, isTestMode } from '../AppContext';
import { gameGroups, startWithAssets } from '../assets/assetGroups';
import { t } from '../i18n';
import { currentLevel, needsLoadoutChoice } from '../loadoutSource';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton, type Button } from '../ui/Button';
import { bindMenuNavigation } from '../ui/MenuNavigator';
import { SCENES } from './keys';

export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super(SCENES.mainMenu);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x2f5a28);
    const font = 'system-ui, sans-serif';
    this.add.text(BASE_WIDTH / 2, 190, t('menu.title'), { fontFamily: font, fontSize: '72px', fontStyle: 'bold', color: '#fff3b0' }).setOrigin(0.5);
    this.add.text(BASE_WIDTH / 2, 270, t('menu.subtitle'), { fontFamily: font, fontSize: '24px', color: '#e8f5c8' }).setOrigin(0.5);
    const items: Button[] = [];
    items.push(createButton(this, BASE_WIDTH / 2, 400, t('menu.play'), () => this.start(), { width: 280, height: 70, fontSize: 34 }));
    items.push(createButton(this, BASE_WIDTH / 2, 490, t('menu.settings'), () => this.scene.start(SCENES.settings), { width: 280, height: 56, fontSize: 26 }));
    if (isDebugAvailable()) {
      items.push(createButton(this, BASE_WIDTH / 2, 570, t('menu.gallery'), () => startWithAssets(this, SCENES.gallery, ['game', 'fiero']), { width: 420, height: 50, fontSize: 22 }));
    }
    const hint = this.add.text(BASE_WIDTH / 2, BASE_HEIGHT - 40, t('menu.hint'), { fontFamily: font, fontSize: '18px', color: '#c5e1a5' }).setOrigin(0.5);

    // Entrada: Enter (CONFIRM) también empieza la partida.
    const input = getInput(this);
    input.stack.reset([CONTEXTS.mainMenu]);
    // Enter o A activan el botón enfocado (el primero es «Jugar»); la cruceta y las flechas recorren el menú.
    bindMenuNavigation(this, items);
    // La ayuda cambia según el dispositivo que se esté usando (teclado o mando).
    const showHint = (d: string): void => void hint.setText(t(d === 'gamepad' ? 'menu.hint.pad' : 'menu.hint'));
    showHint(input.manager.activeDevice);
    const offDevice = input.manager.onDeviceChanged(showHint);
    this.events.once('shutdown', offDevice);
  }

  private start(): void {
    // Las pruebas de navegador (`?test=1`) entran directo al nivel salvo que pidan `&select=1`.
    if (!isTestMode() || new URLSearchParams(window.location.search).get('select') === '1') {
      this.scene.start(SCENES.levelSelection);
      return;
    }
    startWithAssets(this, needsLoadoutChoice(currentLevel(this)) ? SCENES.loadout : SCENES.game, gameGroups());
  }
}
