import Phaser from 'phaser';
import { generateTouchLayout, type LayoutButton } from '../../engine/input';
import { SETTINGS_SERVICE, getCore, getInput, getUiBlocker } from '../AppContext';
import { t, tx } from '../i18n';
import { BASE_WIDTH } from '../projection/boardLayout';
import { createButton, type Button } from '../ui/Button';
import { GranaryBar } from '../ui/GranaryBar';
import { WaveMeter } from '../ui/WaveMeter';
import type { GameScene } from './GameScene';
import { SCENES } from './keys';

const BAR_HEIGHT = 70;
/** Lado mínimo de un botón táctil en píxeles reales de pantalla (CSS). */
const MIN_TOUCH_CSS_PX = 48;

/** UI de pantalla, en una escena paralela con su propia cámara (sin zoom). Registra sus zonas en UiBlocker. */
export class HudScene extends Phaser.Scene {
  private pauseButton: Button | null = null;
  private plannerButton: Button | null = null;
  private grains: Phaser.GameObjects.Text | null = null;
  private shownGrains = -1;
  private granary: GranaryBar | null = null;
  private meter: WaveMeter | null = null;
  private banner: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private flash: Phaser.GameObjects.Rectangle | null = null;
  private wasWarning = false;
  private tutorialBox: Phaser.GameObjects.Container | null = null;
  private tutorialText: Phaser.GameObjects.Text | null = null;
  private tutorialSkip: Button | null = null;
  private tutorialKey = '';
  private touchButtons: Array<{ id: string; button: Button; rect: LayoutButton }> = [];

  constructor() {
    super(SCENES.hud);
  }

  create(): void {
    const blocker = getUiBlocker(this);
    this.add.rectangle(BASE_WIDTH / 2, BAR_HEIGHT / 2, BASE_WIDTH, BAR_HEIGHT, 0x000000, 0.45);
    blocker.set('hud/bar', { x: 0, y: 0, width: BASE_WIDTH, height: BAR_HEIGHT });

    const game0 = this.scene.get(SCENES.game) as GameScene;
    const lvl = game0.levelHud;
    if (lvl) {
      // Con nivel: granero y medidor de oleadas en lugar de la pista; el aviso de avalancha sale como un cartel.
      this.granary = new GranaryBar(this, 20, BAR_HEIGHT / 2 - 6);
      this.meter = new WaveMeter(this, 260, BAR_HEIGHT / 2 - 6, 520, lvl.kinds);
      this.flash = this.add.rectangle(BASE_WIDTH / 2, 360, BASE_WIDTH, 720, 0xd9412b, 0).setDepth(5);
      this.banner = this.add.text(640, 600, '', { fontFamily: 'system-ui, sans-serif', fontSize: '34px', fontStyle: 'bold', color: '#ffffff', stroke: '#8a1c10', strokeThickness: 6 }).setOrigin(0.5).setDepth(6).setVisible(false);
      this.bannerSub = this.add.text(640, 638, '', { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#ffe6d8', stroke: '#8a1c10', strokeThickness: 4 }).setOrigin(0.5).setDepth(6).setVisible(false);
    } else {
      this.add.text(20, BAR_HEIGHT / 2, t('hud.hint'), { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#fff8dc' }).setOrigin(0, 0.5);
    }

    this.pauseButton = createButton(this, BASE_WIDTH - 110, BAR_HEIGHT / 2, t('hud.pause'), () => (this.scene.get(SCENES.game) as GameScene).requestPause(), {
      width: 170,
      height: 48,
      fontSize: 22,
    });
    blocker.set('hud/pause', this.pauseButton.bounds);
    this.plannerButton = createButton(this, 1035, BAR_HEIGHT / 2, t('hud.planner'), () => (this.scene.get(SCENES.game) as GameScene).toggleCamera(), { width: 96, height: 48, fontSize: 20 });
    blocker.set('hud/planner', this.plannerButton.bounds);

    this.add.rectangle(880, BAR_HEIGHT / 2, 190, 44, 0x1d3a18, 0.9).setStrokeStyle(3, 0xf2e6a0, 0.8);
    this.add.text(805, BAR_HEIGHT / 2, '🌾', { fontSize: '26px' }).setOrigin(0.5);
    this.grains = this.add.text(960, BAR_HEIGHT / 2, '', { fontFamily: 'system-ui, sans-serif', fontSize: '28px', fontStyle: 'bold', color: '#ffe14d' }).setOrigin(1, 0.5);

    this.createTouchButtons();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.rebuildTouchButtons, this);

    this.events.on('update', () => {
      const game = this.scene.get(SCENES.game) as GameScene;
      this.updateTouchButtons(game);
      this.updateLevel(game);
      this.updateTutorial(game);
      const grains = game.grains;
      if (grains === this.shownGrains || !this.grains) return;
      const grew = this.shownGrains >= 0 && grains > this.shownGrains;
      this.shownGrains = grains;
      this.grains.setText(String(grains));
      if (grew) this.tweens.add({ targets: this.grains, scale: { from: 1.3, to: 1 }, duration: 220 });
    });

    this.events.once('shutdown', () => {
      this.granary = null;
      this.meter = null;
      this.banner = null;
      this.bannerSub = null;
      this.flash = null;
      blocker.remove('hud/bar');
      blocker.remove('hud/pause');
      blocker.remove('hud/planner');
      blocker.remove('hud/tutorial');
      for (const b of this.touchButtons) {
        blocker.remove(`hud/touch_${b.id}`);
        b.button.destroy();
      }
      this.touchButtons = [];
      this.scale.off(Phaser.Scale.Events.RESIZE, this.rebuildTouchButtons, this);
      this.tutorialSkip?.destroy();
      this.tutorialSkip = null;
      this.tutorialBox = null;
      this.tutorialText = null;
      this.plannerButton?.destroy();
      this.plannerButton = null;
      this.pauseButton?.destroy();
      this.pauseButton = null;
    });
  }

  /** ¿Se dibujan los botones táctiles? Con pantalla táctil como puntero principal, tras tocar la pantalla o con `?touch=1`. */
  private wantsTouchUi(): boolean {
    if (new URLSearchParams(window.location.search).get('touch') === '1') return true;
    if (getInput(this).manager.activeDevice === 'touch') return true;
    return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  }

  /** Botones grandes (≥ 48 px) para acercar, alejar y soltar el objeto; en el borde de la mano dominante. */
  /** Lado de los botones táctiles en px del juego: 64, o más si la pantalla es pequeña para que midan ≥ 48 px reales (CSS). */
  private touchSize(): number {
    const scale = this.scale.displaySize.width / this.scale.gameSize.width;
    return Math.min(120, Math.max(64, Math.ceil(MIN_TOUCH_CSS_PX / Math.max(0.1, scale))));
  }

  /** Al girar o redimensionar la pantalla cambia la escala: se vuelven a generar los botones. */
  private rebuildTouchButtons(): void {
    const blocker = getUiBlocker(this);
    for (const b of this.touchButtons) {
      blocker.remove(`hud/touch_${b.id}`);
      b.button.destroy();
    }
    this.touchButtons = [];
    this.createTouchButtons();
  }

  private createTouchButtons(): void {
    const leftHanded = getCore(this).services.get(SETTINGS_SERVICE).current.accessibility.leftHanded;
    const spec = [
      { id: 'zoom_in', label: '+', run: (g: GameScene) => g.zoomStep(1) },
      { id: 'zoom_out', label: '−', run: (g: GameScene) => g.zoomStep(-1) },
      { id: 'cancel', label: '✕', run: (g: GameScene) => g.cancelPlacement() },
    ];
    const layout = generateTouchLayout({ width: BASE_WIDTH, height: 720 }, spec.map((s) => s.id), { leftHanded, size: this.touchSize() });
    this.touchButtons = layout.flatMap((rect) => {
      const s = spec.find((x) => x.id === rect.id);
      if (!s) return [];
      const button = createButton(this, rect.x + rect.w / 2, rect.y + rect.h / 2, s.label, () => s.run(this.scene.get(SCENES.game) as GameScene), { width: rect.w, height: rect.h, fontSize: 34 });
      button.objects.forEach((o) => (o as Phaser.GameObjects.Image).setDepth(9).setVisible(false));
      return [{ id: rect.id, button, rect }];
    });
  }

  /** Estado de los botones táctiles (pruebas de navegador). */
  touchState(): Array<{ id: string; visible: boolean; x: number; y: number; w: number; h: number }> {
    return this.touchButtons.map((b) => ({ id: b.id, visible: (b.button.objects[0] as Phaser.GameObjects.Image | undefined)?.visible ?? false, x: b.rect.x, y: b.rect.y, w: b.rect.w, h: b.rect.h }));
  }

  private updateTouchButtons(game: GameScene): void {
    const show = this.wantsTouchUi();
    const blocker = getUiBlocker(this);
    for (const b of this.touchButtons) {
      const visible = show && (b.id !== 'cancel' || game.placingObject);
      const was = b.button.objects[0] ? (b.button.objects[0] as Phaser.GameObjects.Image).visible : false;
      if (visible === was) continue;
      b.button.objects.forEach((o) => (o as Phaser.GameObjects.Image).setVisible(visible));
      if (visible) blocker.set(`hud/touch_${b.id}`, b.button.bounds);
      else blocker.remove(`hud/touch_${b.id}`);
    }
  }

  /** Globo de la guía (abajo, con «Saltar tutorial»): aparece mientras `GameScene` tenga un paso activo. */
  private updateTutorial(game: GameScene): void {
    const step = game.tutorialStep;
    const blocker = getUiBlocker(this);
    if (!step) {
      if (this.tutorialBox) {
        this.tutorialBox.destroy();
        this.tutorialBox = null;
        this.tutorialText = null;
        this.tutorialSkip?.destroy();
        this.tutorialSkip = null;
        this.tutorialKey = '';
        blocker.remove('hud/tutorial');
      }
      return;
    }
    if (!this.tutorialBox) {
      const bg = this.add.rectangle(0, 0, 940, 78, 0x10300c, 0.9).setStrokeStyle(3, 0xf2e6a0);
      this.tutorialText = this.add.text(-450, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '22px', color: '#fff8dc', wordWrap: { width: 740 } }).setOrigin(0, 0.5);
      this.tutorialBox = this.add.container(710, 668, [bg, this.tutorialText]).setDepth(7);
      this.tutorialSkip = createButton(this, 1080, 668, t('tutorial.skip'), () => (this.scene.get(SCENES.game) as GameScene).skipTutorial(), { width: 190, height: 44, fontSize: 18 });
      this.tutorialSkip.objects.forEach((o) => (o as Phaser.GameObjects.Image).setDepth(8));
      blocker.set('hud/tutorial', { x: 240, y: 629, width: 940, height: 78 });
    }
    const key = `${step.n}`;
    if (key !== this.tutorialKey) {
      this.tutorialKey = key;
      this.tutorialText?.setText(`${step.n}/${step.total}  ${tx(step.text)}`);
    }
  }

  /** Granero, medidor y cartel de aviso de avalancha. */
  private updateLevel(game: GameScene): void {
    const lvl = game.levelHud;
    if (!lvl) return;
    this.granary?.update(lvl.granary.hp, lvl.granary.max);
    this.meter?.update(lvl.progress);
    const left = lvl.progress.warningLeft;
    const warning = left > 0 && lvl.warning !== null;
    if (warning && lvl.warning) {
      this.banner?.setText(t('wave.warning').replace('{lane}', String(lvl.warning.lane + 1))).setVisible(true);
      this.bannerSub?.setText(t('wave.warning.sub').replace('{s}', String(Math.ceil(left)))).setVisible(true);
      this.flash?.setAlpha(0.06 + 0.05 * Math.sin(this.time.now / 110));
    } else if (this.wasWarning) {
      this.banner?.setVisible(false);
      this.bannerSub?.setVisible(false);
      this.flash?.setAlpha(0);
    }
    this.wasWarning = warning;
  }
}
