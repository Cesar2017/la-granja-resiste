import Phaser from 'phaser';
import type { Rect } from '../projection/BoardProjection';

export interface ButtonOptions {
  readonly width?: number;
  readonly height?: number;
  readonly fontSize?: number;
}

export interface Button {
  readonly bounds: Rect;
  readonly objects: readonly Phaser.GameObjects.GameObject[];
  /** Accionarlo sin ratón (A del mando, Intro). */
  activate(): void;
  /** Resaltar el botón enfocado con el mando o el teclado. */
  focus(on: boolean): void;
  destroy(): void;
}

/** Botón simple (rectángulo + texto) centrado en (x, y). Temporal hasta la UI completa de la Fase 11. */
export function createButton(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, opts: ButtonOptions = {}): Button {
  const width = opts.width ?? 220;
  const height = opts.height ?? 56;
  const bg = scene.add.rectangle(x, y, width, height, 0x3d7a2a).setStrokeStyle(3, 0xf2e6a0).setInteractive({ useHandCursor: true });
  const text = scene.add.text(x, y, label, { fontFamily: 'system-ui, sans-serif', fontSize: `${opts.fontSize ?? 26}px`, color: '#fff8dc' }).setOrigin(0.5);
  bg.on('pointerover', () => bg.setFillStyle(0x4f9a38));
  bg.on('pointerout', () => bg.setFillStyle(0x3d7a2a));
  bg.on('pointerup', onClick);
  return {
    bounds: { x: x - width / 2, y: y - height / 2, width, height },
    objects: [bg, text],
    activate: onClick,
    focus: (on) => bg.setStrokeStyle(on ? 7 : 3, on ? 0xffffff : 0xf2e6a0),
    destroy: () => {
      bg.destroy();
      text.destroy();
    },
  };
}
