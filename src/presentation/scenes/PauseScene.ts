import Phaser from 'phaser';
import { CONTEXTS, registerPauseHandlers } from '../../game/input/farm-actions';
import { getInput } from '../AppContext';
import { t } from '../i18n';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton } from '../ui/Button';
import { bindMenuNavigation } from '../ui/MenuNavigator';
import { SCENES } from './keys';

/** Superposición de pausa. Mientras está abierta, Game y Hud están en pausa y el contexto de entrada `Pause` es modal. */
export class PauseScene extends Phaser.Scene {
  private closing = false;

  constructor() {
    super(SCENES.pause);
  }

  create(): void {
    this.closing = false;
    // El fondo interactivo absorbe los clics para que no lleguen al tablero ni al HUD de debajo.
    this.add.rectangle(BASE_WIDTH / 2, BASE_HEIGHT / 2, BASE_WIDTH, BASE_HEIGHT, 0x000000, 0.6).setInteractive();
    this.add.text(BASE_WIDTH / 2, 230, t('pause.title'), { fontFamily: 'system-ui, sans-serif', fontSize: '64px', fontStyle: 'bold', color: '#fff3b0' }).setOrigin(0.5);
    const items = [
      createButton(this, BASE_WIDTH / 2, 360, t('pause.resume'), () => this.resume(), { width: 280, height: 64, fontSize: 30 }),
      createButton(this, BASE_WIDTH / 2, 450, t('pause.quit'), () => this.quit(), { width: 280, height: 64, fontSize: 30 }),
    ];
    bindMenuNavigation(this, items);

    // Esc o P (CANCEL / PAUSE en el contexto Pause) reanudan.
    const off = registerPauseHandlers(getInput(this).dispatcher, { resume: () => this.resume() });
    this.events.once('shutdown', off);
  }

  private resume(): void {
    if (this.closing) return;
    this.closing = true;
    getInput(this).stack.pop(CONTEXTS.pause);
    this.scene.resume(SCENES.game);
    this.scene.resume(SCENES.hud);
    this.scene.stop();
  }

  private quit(): void {
    if (this.closing) return;
    this.closing = true;
    this.scene.stop(SCENES.hud);
    this.scene.stop(SCENES.game);
    this.scene.stop();
    this.scene.start(SCENES.mainMenu); // MainMenu reinicia la pila de contextos (retira el Pause huérfano)
  }
}
