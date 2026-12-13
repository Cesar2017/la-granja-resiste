import Phaser from 'phaser';
import { GameCore } from '../../engine/core/GameCore';
import { LocalStorageAdapter, MemoryStorageAdapter, SettingsStore, type StorageAdapter } from '../../engine/save';
import { DEFAULT_SETTINGS, SETTINGS_KEY, SettingsSchema } from '../../game/settings';
import { SETTINGS_SERVICE, isDebugAvailable, setCore } from '../AppContext';
import { announceLoad, announceNoStorage } from '../saveNotices';
import { SCENES } from './keys';

/** Crea el GameCore, carga los ajustes del jugador y pasa a Preload. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.boot);
  }

  create(): void {
    const seedParam = new URLSearchParams(window.location.search).get('seed');
    const seed = seedParam !== null && Number.isFinite(Number(seedParam)) ? Number(seedParam) : 1;
    const core = GameCore.boot({ seed, debug: isDebugAvailable() });
    setCore(this.game, core);
    core.logger.info('La Granja Resiste: núcleo listo');

    void this.loadSettings(core).then(() => this.scene.start(SCENES.preload));
  }

  private async loadSettings(core: GameCore): Promise<void> {
    const store = new SettingsStore(this.storage(core), SETTINGS_KEY, SettingsSchema, DEFAULT_SETTINGS, core.logger, { version: 1 });
    await store.load();
    announceLoad('settings', store.loadStatus); // nunca lanza: ante un guardado ausente o corrupto usa los valores por defecto
    core.services.register(SETTINGS_SERVICE, store);
  }

  /** localStorage puede estar bloqueado (modo privado, políticas): se usa memoria y se avisa. */
  private storage(core: GameCore): StorageAdapter {
    try {
      return new LocalStorageAdapter(window.localStorage);
    } catch (err) {
      core.logger.warn('localStorage no disponible: los ajustes no se guardarán', err);
      announceNoStorage();
      return new MemoryStorageAdapter();
    }
  }
}
