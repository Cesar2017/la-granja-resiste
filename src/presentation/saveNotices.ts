import type { LoadStatus } from '../engine/save';
import { t, type TextKey } from './i18n';
import { showToast } from './ui/Toast';

/** Avisa al jugador si al cargar sus datos hubo que recuperar la copia de seguridad o empezar de cero. */
export function announceLoad(kind: 'progress' | 'settings', status: LoadStatus): void {
  if (status === 'backup') showToast(t(`save.recovered.${kind}` as TextKey), 6000);
  else if (status === 'reset') showToast(t(`save.reset.${kind}` as TextKey), 7000);
}

/** Avisa de que el navegador no deja guardar (modo privado, permisos): la partida funciona pero no se recuerda. */
export function announceNoStorage(): void {
  showToast(t('save.no_storage'), 7000);
}
