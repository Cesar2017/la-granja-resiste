import type Phaser from 'phaser';
import { rawContent } from '../../game/content/rawContent';
import { AssetsManifestSchema, type AssetEntry } from '../../game/content/schemas/assetsManifest';
import { SCENES } from '../scenes/keys';

/** Grupos que necesita una partida: el principal y, con `?walk=fiero`, la hoja de caminata «fiera». */
export function gameGroups(): string[] {
  return new URLSearchParams(window.location.search).get('walk') === 'fiero' ? ['game', 'fiero'] : ['game'];
}

/** Entradas del manifiesto de los grupos pedidos (vacío si el manifiesto es inválido: Preload ya lo muestra como error). */
export function entriesOf(groups: readonly string[]): AssetEntry[] {
  const manifest = AssetsManifestSchema.safeParse(rawContent.assetsManifest);
  if (!manifest.success) return [];
  return groups.flatMap((g) => manifest.data.groups[g] ?? []);
}

/** ¿Están ya en memoria todas las texturas de esos grupos? */
export function groupsLoaded(scene: Phaser.Scene, groups: readonly string[]): boolean {
  return entriesOf(groups).every((e) => scene.textures.exists(e.key));
}

/**
 * Entra a una escena que necesita imágenes (partida, selección de objetos, galería). Si los grupos ya están cargados va directo;
 * si no, pasa por la pantalla de carga (SYSTEMS_SPECIFICATION §23: los grupos pesados se piden al usarlos, no al arrancar).
 */
export function startWithAssets(scene: Phaser.Scene, target: string, groups: readonly string[], data?: object): void {
  if (groupsLoaded(scene, groups)) scene.scene.start(target, data);
  else scene.scene.start(SCENES.loading, { target, groups, data });
}
