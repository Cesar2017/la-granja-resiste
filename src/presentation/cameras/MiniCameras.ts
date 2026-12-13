import Phaser from 'phaser';
import type { AntSnapshot } from '../../game/session';
import type { SegmentKind } from '../../game/waves/WaveDirector';
import { t } from '../i18n';
import type { BoardProjection } from '../projection/BoardProjection';
import { CHAMBER_COLORS, chambers, findQueen, tunnelDots, visibleMiniCameras } from './nestMap';

/** La maqueta del túnel vive lejos de las demás zonas del mundo (principal 0.., plano 4000..). */
const DIORAMA_X = 8000;
const W = 200;
const H = 108;
const MARGIN = 10;
const TOP = 720 - H - 6;
const NEST_VIEW = { x: MARGIN, y: TOP, width: W, height: H };
const QUEEN_VIEW = { x: 1280 - MARGIN - W, y: TOP, width: W, height: H };
const QUEEN_ZOOM = 1.7;
const REFRESH = 0.1;
const FRAME_DEPTH = 1300;

export interface MiniSource {
  progress(): { index: number; phase: string } | null;
  kinds(): SegmentKind[];
  ants(): readonly AntSnapshot[];
}

/**
 * Cámaras pequeñas de las esquinas (SYSTEMS_SPECIFICATION §16): el **minimapa del nido** (una maqueta del túnel con las
 * cámaras de las próximas oleadas y las hormigas en marcha) y el **seguimiento de la Reina** (`startFollow` sobre un
 * objeto invisible que va a su casilla). Son solo vista: leen la simulación y no la modifican.
 */
export class MiniCameras {
  private readonly nestCam: Phaser.Cameras.Scene2D.Camera;
  private readonly queenCam: Phaser.Cameras.Scene2D.Camera;
  private readonly dioramaGfx: Phaser.GameObjects.Graphics;
  private readonly dioramaObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly frames: Phaser.GameObjects.GameObject[] = [];
  private readonly nestFrame: Phaser.GameObjects.GameObject[] = [];
  private readonly queenFrame: Phaser.GameObjects.GameObject[] = [];
  private readonly proxy: Phaser.GameObjects.Rectangle;
  private acc = REFRESH;
  private ants: readonly AntSnapshot[] = [];
  private time = 0;
  private planner = false;
  private nestOn = false;
  private queenOn = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly projection: BoardProjection,
    private readonly source: MiniSource,
    private readonly hasLevel: boolean,
    /** Registra objetos de interfaz en la cámara fija (la principal los ignora). */
    private readonly addUi: (objects: readonly Phaser.GameObjects.GameObject[]) => void,
    uiObjects: readonly Phaser.GameObjects.GameObject[],
  ) {
    const cams = scene.cameras;
    this.nestCam = cams.add(NEST_VIEW.x, NEST_VIEW.y, W, H, false, 'nest').setScroll(DIORAMA_X, 0).setVisible(false);
    this.queenCam = cams.add(QUEEN_VIEW.x, QUEEN_VIEW.y, W, H, false, 'queen').setZoom(QUEEN_ZOOM).setVisible(false);
    this.queenCam.ignore([...uiObjects]);

    this.dioramaGfx = scene.add.graphics().setDepth(1);
    this.dioramaObjects.push(this.dioramaGfx);
    this.proxy = scene.add.rectangle(640, 360, 2, 2, 0x000000, 0).setVisible(false);
    this.queenCam.startFollow(this.proxy, true, 0.1, 0.1);

    this.makeFrame(NEST_VIEW, t('minimap.title'), this.nestFrame);
    this.makeFrame(QUEEN_VIEW, t('queencam.title'), this.queenFrame);
    this.addUi(this.frames);
    // Las cámaras pequeñas no dibujan los marcos (los ve la cámara fija) ni, la del nido, nada fuera de la maqueta.
    this.nestCam.ignore([...this.frames]);
    this.queenCam.ignore([...this.frames]);
    scene.cameras.main.ignore(this.dioramaObjects);
    this.refreshVisibility();
  }

  get nestVisible(): boolean {
    return this.nestOn;
  }

  get queenVisible(): boolean {
    return this.queenOn;
  }

  setPlannerOpen(open: boolean): void {
    this.planner = open;
    this.refreshVisibility();
  }

  update(dt: number): void {
    this.time += dt;
    this.acc += dt;
    if (this.acc < REFRESH) return;
    this.acc = 0;
    this.ants = this.source.ants();
    const queen = findQueen(this.ants);
    if (queen) {
      const p = this.projection.worldToScreen({ lane: queen.laneVisual, x: queen.x });
      this.proxy.setPosition(p.x, p.y + 4);
    }
    const hadQueen = this.queenOn;
    this.refreshVisibility(queen !== null);
    if (this.queenOn && !hadQueen && queen) this.queenCam.centerOn(this.proxy.x, this.proxy.y);
    if (this.nestOn) this.drawDiorama();
  }

  destroy(): void {
    const cams = this.scene.cameras as Phaser.Cameras.Scene2D.CameraManager | undefined;
    this.queenCam.stopFollow();
    if (cams?.main) {
      cams.remove(this.nestCam);
      cams.remove(this.queenCam);
    }
    this.proxy.destroy();
    this.dioramaObjects.forEach((o) => o.destroy());
    this.frames.forEach((o) => o.destroy());
  }

  private refreshVisibility(queenAlive = this.queenOn): void {
    const v = visibleMiniCameras({ hasLevel: this.hasLevel, queenAlive, plannerOpen: this.planner });
    this.nestOn = v.nest;
    this.queenOn = v.queen;
    this.nestCam.setVisible(v.nest);
    this.queenCam.setVisible(v.queen);
    for (const o of this.nestFrame) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(v.nest);
    for (const o of this.queenFrame) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(v.queen);
  }

  private makeFrame(view: { x: number; y: number; width: number; height: number }, title: string, bucket: Phaser.GameObjects.GameObject[]): void {
    const g = this.scene.add.graphics().setDepth(FRAME_DEPTH);
    g.lineStyle(3, 0xf2e6a0, 0.9).strokeRect(view.x - 1.5, view.y - 1.5, view.width + 3, view.height + 3);
    const label = this.scene.add
      .text(view.x, view.y - 18, title, { fontFamily: 'system-ui, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#fff3b0', backgroundColor: '#1d3a18cc' })
      .setDepth(FRAME_DEPTH + 1);
    label.setOrigin(0, 0);
    bucket.push(g, label);
    this.frames.push(g, label);
  }

  /** Maqueta: túnel con una cámara por segmento del guion y puntos-hormiga que avanzan hacia la salida. */
  private drawDiorama(): void {
    const g = this.dioramaGfx;
    g.clear();
    const x0 = DIORAMA_X;
    g.fillStyle(0x2b1d12, 1).fillRect(x0, 0, W, H);
    g.fillStyle(0x4a3322, 1).fillRoundedRect(x0 + 6, 34, W - 12, 52, 12);
    const progress = this.source.progress();
    const list = chambers(this.source.kinds(), progress?.index ?? -1);
    if (list.length > 0) {
      const gap = 3;
      const slot = (W - 24 - gap * (list.length - 1)) / list.length;
      list.forEach((c, i) => {
        const cx = x0 + 12 + i * (slot + gap);
        const alpha = c.state === 'done' ? 0.28 : c.state === 'current' ? 1 : 0.75;
        g.fillStyle(CHAMBER_COLORS[c.kind], alpha).fillRoundedRect(cx, 40, slot, 24, 4);
        if (c.state === 'current') {
          const pulse = 0.6 + 0.4 * Math.sin(this.time * 6);
          g.lineStyle(2, 0xfff3b0, pulse).strokeRoundedRect(cx - 1, 39, slot + 2, 26, 5);
        }
      });
    }
    const alive = this.ants.length;
    g.fillStyle(0xb8402e, 1);
    for (const dx of tunnelDots(alive, this.time, W - 24)) g.fillCircle(x0 + 12 + dx, 76, 2.4);
    g.fillStyle(0xfff3b0, 0.9).fillRect(x0 + 6, 38, 3, 44); // salida al campo
  }
}
