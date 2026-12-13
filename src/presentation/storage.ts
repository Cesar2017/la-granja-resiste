import type { GameCore } from '../engine/core/GameCore';
import { LocalStorageAdapter, MemoryStorageAdapter, type StorageAdapter } from '../engine/save';
import { isTestMode } from './AppContext';
import { announceNoStorage } from './saveNotices';

/**
 * Almacén de los datos del jugador. localStorage puede estar bloqueado (modo privado, políticas): se usa memoria y se avisa.
 * Las pruebas de navegador (`?test=1`) usan memoria para que no dependan del perfil del navegador.
 */
export function pickStorage(core: GameCore): StorageAdapter {
  if (isTestMode()) return new MemoryStorageAdapter();
  try {
    return new LocalStorageAdapter(window.localStorage);
  } catch (err) {
    core.logger.warn('localStorage no disponible: los datos no se guardarán', err);
    announceNoStorage();
    return new MemoryStorageAdapter();
  }
}
