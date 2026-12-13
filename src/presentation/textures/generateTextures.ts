import type Phaser from 'phaser';

export const TEXTURES = {
  /** Sombra elíptica suave bajo las unidades voladoras (alada). */
  shadow: 'fx/shadow',
  /** Punto blando para partículas (barro, agua, destellos). */
  dot: 'fx/dot',
} as const;

/**
 * Texturas del juego que no vienen de un atlas: se dibujan una vez en Preload (SPRITE_ANALYSIS §7).
 * Idempotente. Las losetas de terreno y el rastro de feromona llegan con sus fases.
 */
export function generateTextures(scene: Phaser.Scene): void {
  const tex = scene.textures;
  if (!tex.exists(TEXTURES.shadow)) {
    const canvas = tex.createCanvas(TEXTURES.shadow, 64, 24);
    const ctx = canvas?.getContext();
    if (canvas && ctx) {
      ctx.save();
      ctx.translate(32, 12);
      ctx.scale(1, 12 / 32);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 32);
      g.addColorStop(0, 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      canvas.refresh();
    }
  }
  if (!tex.exists(TEXTURES.dot)) {
    const canvas = tex.createCanvas(TEXTURES.dot, 16, 16);
    const ctx = canvas?.getContext();
    if (canvas && ctx) {
      const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 16, 16);
      canvas.refresh();
    }
  }
}
