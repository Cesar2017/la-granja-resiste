import Phaser from 'phaser';
import { ContentValidationError, formatIssue } from '../../engine/data';
import { CONTENT, loadContent } from '../../game/content/loadContent';
import { rawContent } from '../../game/content/rawContent';
import { entriesOf } from '../assets/assetGroups';
import { AnimationRegistry } from '../animation/AnimationRegistry';
import { ANIMATION_SERVICE, CONTENT_SERVICE, PROGRESS_SERVICE, SETTINGS_SERVICE, getCore, isTestMode } from '../AppContext';
import { toRules } from '../../game/content/schemas/progression';
import { ProgressService } from '../../game/progression/ProgressService';
import { pickStorage } from '../storage';
import { t } from '../i18n';
import { announceLoad } from '../saveNotices';
import { installAccessibility } from '../accessibility';
import { installInput } from '../input/installInput';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { generateTextures } from '../textures/generateTextures';
import { SCENES } from './keys';

/** Valida el JSON y registra el contenido. Si falla, muestra los errores (pantalla FatalError de desarrollo). */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.preload);
  }

  /** Carga el grupo `core` del manifiesto. Si el manifiesto es inválido, `create` mostrará el error. */
  preload(): void {
    // Las imágenes pesadas (grupos `game` y `fiero`) se cargan al entrar en una partida (`startWithAssets`), no al arrancar.
    this.load.setBaseURL(import.meta.env.BASE_URL);
    for (const e of entriesOf(['core'])) {
      if (e.type === 'atlas' && e.atlasJson) this.load.atlas(e.key, e.url, e.atlasJson);
      else if (e.type === 'image') this.load.image(e.key, e.url);
    }
  }

  create(): void {
    const core = getCore(this);
    try {
      const content = loadContent(rawContent);
      core.services.register(CONTENT_SERVICE, content);
      core.services.register(ANIMATION_SERVICE, new AnimationRegistry(content.get(CONTENT.animations)));
      generateTextures(this);
      installInput(this.game, core, content);
      installAccessibility(this.game, core.services.get(SETTINGS_SERVICE));
      const progress = new ProgressService(pickStorage(core), toRules(content.get(CONTENT.progression)), core.logger, content.get(CONTENT.achievements));
      core.services.register(PROGRESS_SERVICE, progress);
      // Carga el avance (nunca lanza: sin guardado o con uno corrupto empieza de cero) y entra al menú.
      void progress.load().then(() => {
        announceLoad('progress', progress.loadStatus);
        // Pruebas de carga: marca el momento en que el juego ya puede mostrar el menú.
        if (isTestMode()) (window as unknown as { __LGR_LOADED__?: number }).__LGR_LOADED__ = performance.now();
        this.scene.start(SCENES.mainMenu);
      });
    } catch (err) {
      this.showFatal(err);
    }
  }

  private showFatal(err: unknown): void {
    const lines = err instanceof ContentValidationError ? err.issues.map(formatIssue) : [err instanceof Error ? err.message : String(err)];
    getCore(this).logger.error(t('error.fatal'), err);
    this.add.text(BASE_WIDTH / 2, 80, t('error.fatal'), { fontFamily: 'system-ui, sans-serif', fontSize: '34px', color: '#ff8a80' }).setOrigin(0.5, 0);
    this.add
      .text(60, 150, lines.join('\n'), { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '16px', color: '#ffffff', wordWrap: { width: BASE_WIDTH - 120 } })
      .setOrigin(0, 0);
    this.add.text(BASE_WIDTH / 2, BASE_HEIGHT - 50, t('error.hint'), { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#ffe082' }).setOrigin(0.5);
  }
}
