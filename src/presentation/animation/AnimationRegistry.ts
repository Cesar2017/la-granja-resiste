import type { AnimationsFile, CharacterAnim } from '../../game/content/schemas/animations';
import { AnimationController } from './AnimationController';

/**
 * Índice de `animations.json`. Crea un `AnimationController` por vista a partir del id lógico
 * de la hormiga o defensa (`obrera`, `gallina`...). Añadir un personaje no requiere tocar código.
 */
export class AnimationRegistry {
  constructor(private readonly data: AnimationsFile) {}

  /** Ids lógicos (hormigas y defensas) que tienen animación. */
  entityIds(): string[] {
    return Object.keys(this.data.stateClips);
  }

  has(entityId: string): boolean {
    return entityId in this.data.stateClips;
  }

  character(characterKey: string): CharacterAnim {
    const c = this.data.characters[characterKey];
    if (!c) throw new Error(`Personaje de animación desconocido: "${characterKey}"`);
    return c;
  }

  /** Clave del personaje (`ant_obrera`) de un id lógico (`obrera`). */
  characterKeyOf(entityId: string): string {
    const sc = this.data.stateClips[entityId];
    if (!sc) throw new Error(`"${entityId}" no tiene animaciones en animations.json`);
    return sc.character;
  }

  /** Fotograma base del atlas (`ant/obrera`) de un id lógico. */
  frameOf(entityId: string): string {
    return this.character(this.characterKeyOf(entityId)).frame;
  }

  createController(entityId: string, phase = 0): AnimationController {
    const sc = this.data.stateClips[entityId];
    if (!sc) throw new Error(`"${entityId}" no tiene animaciones en animations.json`);
    return new AnimationController(sc.character, this.character(sc.character), sc.stateClips, phase);
  }
}
