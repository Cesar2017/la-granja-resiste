import type { Rect } from '../projection/BoardProjection';

/**
 * Registro de zonas de pantalla ocupadas por la UI (botones del HUD, paneles).
 * El tablero consulta aquí antes de interpretar un puntero: un clic sobre un botón no selecciona casilla.
 * Es independiente del orden en que Phaser reparte los eventos entre escenas.
 */
export class UiBlocker {
  private readonly zones = new Map<string, Rect>();

  set(id: string, rect: Rect): void {
    this.zones.set(id, rect);
  }

  remove(id: string): void {
    this.zones.delete(id);
  }

  clear(): void {
    this.zones.clear();
  }

  blocks(px: number, py: number): boolean {
    for (const r of this.zones.values()) {
      if (px >= r.x && px < r.x + r.width && py >= r.y && py < r.y + r.height) return true;
    }
    return false;
  }
}
