import type Phaser from 'phaser';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { PLANNER_TOP, TACTICAL_ORIGIN_X } from '../projection/topDownLayout';
import { ShotQueue, clampView, shakeIntensity, shotAllowed, shotView, type Point, type ShotKind, type View } from './shots';

export type CameraMode = 'lateral' | 'planner';

export interface CameraPrefs {
  readonly reduceMotion: boolean;
  readonly antEyeEnabled: boolean;
}

const WORLD = { width: BASE_WIDTH, height: BASE_HEIGHT };
const HOME: View = { zoom: 1, centerX: BASE_WIDTH / 2, centerY: BASE_HEIGHT / 2 };

/**
 * Cámaras de la partida (ADR-011): la principal enfoca el mundo lateral; una segunda enfoca la capa táctica, dibujada en
 * otra zona del mismo mundo (x ≥ 4000), y se muestra a pantalla completa bajo la barra del HUD. No hay que hacer `ignore`:
 * cada cámara solo ve su zona. Mientras el plano está abierto la cámara principal deja de recibir punteros.
 */
export class CameraDirector {
  private readonly planner: Phaser.Cameras.Scene2D.Camera;
  private current: CameraMode = 'lateral';
  private readonly shots = new ShotQueue();
  /** Vista que fija el jugador (zoom y paneo táctico); las tomas parten de ella y vuelven a ella. */
  private manual: View = HOME;
  private lastShot: ShotKind | null = null;
  private rotation = 0;
  private ui: Phaser.Cameras.Scene2D.Camera | null = null;
  private offUi: (() => void) | null = null;
  private readonly uiSet = new Set<Phaser.GameObjects.GameObject>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onChange: (mode: CameraMode) => void = () => undefined,
    private readonly prefs: () => CameraPrefs = () => ({ reduceMotion: false, antEyeEnabled: true }),
  ) {
    this.planner = scene.cameras.add(0, PLANNER_TOP, BASE_WIDTH, BASE_HEIGHT - PLANNER_TOP, false, 'planner');
    this.planner.setScroll(TACTICAL_ORIGIN_X, PLANNER_TOP);
    this.planner.setVisible(false);
  }

  get mode(): CameraMode {
    return this.current;
  }

  toggle(): void {
    this.set(this.current === 'lateral' ? 'planner' : 'lateral');
  }

  set(mode: CameraMode): void {
    if (mode === this.current) return;
    this.current = mode;
    const open = mode === 'planner';
    this.scene.cameras.main.inputEnabled = !open;
    this.ui?.setVisible(!open);
    if (open) {
      this.planner.setVisible(true);
      this.planner.fadeIn(180);
    } else {
      this.planner.setVisible(false);
    }
    this.onChange(mode);
  }

  /**
   * Los objetos de interfaz que viven en la escena (barra de objetos, poderes, panel) los dibuja una cámara fija encima de
   * la principal: así las tomas (zoom, giro, sacudida) no los mueven ni descolocan. La cámara principal los ignora y la
   * fija ignora todo lo demás, también lo que se cree después.
   */
  attachUi(objects: readonly Phaser.GameObjects.GameObject[]): void {
    const ui = this.scene.cameras.add(0, 0, BASE_WIDTH, BASE_HEIGHT, false, 'ui');
    const set = this.uiSet;
    objects.forEach((o) => set.add(o));
    this.scene.cameras.main.ignore([...objects]);
    for (const o of this.scene.children.list) if (!set.has(o)) ui.ignore(o);
    const onAdded = (o: Phaser.GameObjects.GameObject): void => {
      if (!set.has(o)) ui.ignore(o);
    };
    this.scene.events.on('addedtoscene', onAdded);
    this.offUi = () => this.scene.events.off('addedtoscene', onAdded);
    this.ui = ui;
  }

  /** Añade objetos de interfaz después de `attachUi`: solo los dibuja la cámara fija. */
  addUi(objects: readonly Phaser.GameObjects.GameObject[]): void {
    const ui = this.ui;
    if (!ui) return;
    this.scene.cameras.main.ignore([...objects]);
    for (const o of objects) {
      this.uiSet.add(o);
      o.cameraFilter &= ~ui.id; // el aviso de «objeto nuevo» ya lo había apartado de la cámara fija
    }
  }

  /** ¿Hay una toma automática en curso? (la entrada nunca se bloquea por ello). */
  get shotActive(): ShotKind | null {
    return this.shots.active?.kind ?? null;
  }

  /** Última toma aceptada (para pruebas y depuración). */
  get lastAcceptedShot(): ShotKind | null {
    return this.lastShot;
  }

  get zoom(): number {
    return this.manual.zoom;
  }

  /** Pide una toma. Se ignora con el plano abierto, con «reducir movimiento» o si hay otra de mayor prioridad. */
  request(kind: ShotKind, focus: Point): boolean {
    if (this.current === 'planner' || !shotAllowed(kind, this.prefs())) return false;
    const ok = this.shots.request(kind, focus);
    if (ok) this.lastShot = kind;
    return ok;
  }

  /** Sacudida de la cámara principal; la intensidad se reduce a 0 con «reducir movimiento». */
  shake(intensity: number, durationMs = 250): void {
    const amount = shakeIntensity(intensity, this.prefs().reduceMotion);
    if (amount > 0) this.scene.cameras.main.shake(durationMs, amount);
  }

  /** Zoom del jugador (0,8–1,6, con límites del mundo). */
  zoomBy(factor: number): void {
    this.setManual({ ...this.manual, zoom: this.manual.zoom * factor });
  }

  /** Paneo del jugador en píxeles de mundo. */
  panBy(dx: number, dy: number): void {
    this.setManual({ ...this.manual, centerX: this.manual.centerX + dx, centerY: this.manual.centerY + dy });
  }

  resetView(): void {
    this.setManual(HOME);
  }

  /** Punto del mundo bajo un punto de pantalla (la entrada convierte con esto: el zoom y el giro no la desajustan). */
  toWorld(x: number, y: number): Point {
    const p = this.scene.cameras.main.getWorldPoint(x, y);
    return { x: p.x, y: p.y };
  }

  /** Avanza las tomas `dt` segundos reales y aplica la vista a la cámara principal. */
  update(dt: number): void {
    const shot = this.shots.update(dt);
    if (shot) {
      const { view, rotation } = shotView(shot.kind, shot.elapsed, this.manual, shot.focus, WORLD);
      this.apply(view, rotation);
    } else {
      this.apply(this.manual, 0);
    }
  }

  private setManual(view: View): void {
    this.manual = clampView(view, WORLD);
    if (!this.shots.active) this.apply(this.manual, 0);
  }

  private apply(view: View, rotation: number): void {
    const cam = this.scene.cameras.main;
    if (cam.zoom !== view.zoom) cam.setZoom(view.zoom);
    if (this.rotation !== rotation) {
      this.rotation = rotation;
      cam.setRotation(rotation);
    }
    cam.centerOn(view.centerX, view.centerY);
  }

  destroy(): void {
    // Al apagarse la escena Phaser puede haber destruido ya su gestor de cámaras: solo se limpia lo que siga vivo.
    const cameras = this.scene.cameras as Phaser.Cameras.Scene2D.CameraManager | undefined;
    this.offUi?.();
    this.offUi = null;
    if (!cameras?.main) return;
    cameras.main.inputEnabled = true;
    cameras.main.setZoom(1);
    cameras.main.setRotation(0);
    cameras.main.centerOn(HOME.centerX, HOME.centerY);
    cameras.remove(this.planner);
    if (this.ui) cameras.remove(this.ui);
    this.ui = null;
  }
}
