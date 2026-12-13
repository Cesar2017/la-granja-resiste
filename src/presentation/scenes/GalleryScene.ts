import Phaser from 'phaser';
import { AnimationsFileSchema, PRESET_IDS } from '../../game/content/schemas/animations';
import { CONTEXTS } from '../../game/input/farm-actions';
import { AnimationRegistry } from '../animation/AnimationRegistry';
import { ProceduralAnimator } from '../animation/ProceduralAnimator';
import { getAnimations, getInput } from '../AppContext';
import { t } from '../i18n';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton, type Button } from '../ui/Button';
import { PuppetView } from '../views/PuppetView';
import { SCENES } from './keys';

type Tab = 'obj' | 'ant' | 'ui' | 'scene' | 'presets' | 'walk';
type Bg = 'grass' | 'white' | 'dark';

const TABS: ReadonlyArray<readonly [Tab, Parameters<typeof t>[0]]> = [
  ['obj', 'gallery.tab.obj'],
  ['ant', 'gallery.tab.ant'],
  ['ui', 'gallery.tab.ui'],
  ['scene', 'gallery.tab.scene'],
  ['presets', 'gallery.tab.presets'],
  ['walk', 'gallery.tab.walk'],
];
const BG_COLORS: Readonly<Record<Bg, number>> = { grass: 0x5a9a3c, white: 0xffffff, dark: 0x171a21 };
const BG_LABELS: Readonly<Record<Bg, string>> = { grass: '#10300a', white: '#222222', dark: '#e0e0e0' };
const ANTS_WITH_WALK = ['obrera', 'soldado', 'cortadora', 'alada', 'excavadora', 'acida', 'ladrona', 'reina'];
const BODY_TOP = 110;

/**
 * Galería de depuración (Fase 2): cada sprite del atlas, cada preset de títere y los ciclos de caminata,
 * sobre pasto, blanco y fondo oscuro, a escala 1.0 y 0.6. Solo está disponible en modo depuración.
 */
export class GalleryScene extends Phaser.Scene {
  private tab: Tab = 'ant';
  private bg: Bg = 'grass';
  private scale1 = 1;
  private animator = new ProceduralAnimator();
  private views: PuppetView[] = [];
  private objects: Phaser.GameObjects.GameObject[] = [];
  private presetViews: Array<{ view: PuppetView; rebuild: () => void; finishedFor: number }> = [];
  private buttons: Button[] = [];

  constructor() {
    super(SCENES.gallery);
  }

  create(): void {
    this.animator = new ProceduralAnimator();
    getInput(this).stack.reset([CONTEXTS.mainMenu]);
    this.buildControls();
    this.rebuild();
    this.events.once('shutdown', () => {
      this.clearBody();
      this.buttons.forEach((b) => b.destroy());
      this.buttons = [];
    });
  }

  override update(_time: number, delta: number): void {
    const dt = delta / 1000;
    this.animator.update(dt);
    // Los clips de un solo disparo (muerte, retroceso) se reinician tras una pausa para poder verlos en bucle.
    for (const p of this.presetViews) {
      if (p.view.controller.finished) {
        p.finishedFor += dt;
        if (p.finishedFor > 0.8) {
          p.finishedFor = 0;
          p.rebuild();
        }
      }
    }
  }

  private buildControls(): void {
    const w = 128;
    TABS.forEach(([tab, key], i) => {
      this.buttons.push(
        createButton(this, 70 + i * (w + 8), 28, t(key), () => {
          this.tab = tab;
          this.rebuild();
        }, { width: w, height: 38, fontSize: 17 }),
      );
    });
    (['grass', 'white', 'dark'] as const).forEach((bg, i) => {
      this.buttons.push(
        createButton(this, 70 + i * (w + 8), 72, t(`gallery.bg.${bg}`), () => {
          this.bg = bg;
          this.rebuild();
        }, { width: w, height: 38, fontSize: 17 }),
      );
    });
    ([1, 0.6] as const).forEach((s, i) => {
      this.buttons.push(
        createButton(this, 520 + i * (w + 8), 72, `×${s}`, () => {
          this.scale1 = s;
          this.rebuild();
        }, { width: 80, height: 38, fontSize: 17 }),
      );
    });
    this.buttons.push(createButton(this, BASE_WIDTH - 90, 28, t('gallery.back'), () => this.scene.start(SCENES.mainMenu), { width: 150, height: 38, fontSize: 17 }));
  }

  private clearBody(): void {
    this.views.forEach((v) => v.destroy());
    this.views = [];
    this.objects.forEach((o) => o.destroy());
    this.objects = [];
    this.presetViews = [];
  }

  private rebuild(): void {
    this.clearBody();
    const bgRect = this.add.rectangle(0, BODY_TOP, BASE_WIDTH, BASE_HEIGHT - BODY_TOP, BG_COLORS[this.bg]).setOrigin(0, 0).setDepth(-10);
    this.objects.push(bgRect);
    switch (this.tab) {
      case 'obj':
        this.showEntities('obj/', 'idle');
        break;
      case 'ant':
        this.showEntities('ant/', 'walking');
        break;
      case 'ui':
        this.showStatic('ui/power/');
        break;
      case 'scene':
        this.showStatic('scene/');
        break;
      case 'presets':
        this.showPresets();
        break;
      case 'walk':
        this.showWalk();
        break;
    }
  }

  private frameNames(prefix: string): string[] {
    const atlas = this.textures.get('granja_base');
    return atlas.getFrameNames().filter((n) => n.startsWith(prefix)).sort();
  }

  private grid(count: number, cellW: number, cellH: number): Array<{ x: number; y: number }> {
    const cols = Math.max(1, Math.floor((BASE_WIDTH - 40) / cellW));
    const left = (BASE_WIDTH - Math.min(count, cols) * cellW) / 2;
    return Array.from({ length: count }, (_, i) => ({
      x: left + (i % cols) * cellW + cellW / 2,
      y: BODY_TOP + 30 + Math.floor(i / cols) * cellH + cellH * 0.8,
    }));
  }

  private label(x: number, y: number, text: string): void {
    this.objects.push(
      this.add.text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: '13px', color: BG_LABELS[this.bg] }).setOrigin(0.5, 0),
    );
  }

  private deps(): { scene: Phaser.Scene; animator: ProceduralAnimator; registry: AnimationRegistry } {
    return { scene: this, animator: this.animator, registry: getAnimations(this) };
  }

  /** Sprites con animación propia (objetos en reposo, hormigas caminando). */
  private showEntities(prefix: string, state: string): void {
    const names = this.frameNames(prefix);
    const cellW = Math.round(150 * this.scale1) + 20;
    const cellH = Math.round(150 * this.scale1) + 40;
    const spots = this.grid(names.length, cellW, cellH);
    names.forEach((frame, i) => {
      const id = frame.slice(prefix.length);
      const spot = spots[i];
      if (!spot) return;
      const registry = getAnimations(this);
      if (registry.has(id)) {
        const v = new PuppetView(this.deps(), id, { x: spot.x, y: spot.y, scale: this.scale1, phase: i * 0.13 });
        v.setState(state);
        this.views.push(v);
      } else {
        this.objects.push(this.add.image(spot.x, spot.y, 'granja_base', frame).setScale(this.scale1).setOrigin(0.5, 1));
      }
      this.label(spot.x, spot.y + 6, id);
    });
  }

  private showStatic(prefix: string): void {
    const names = this.frameNames(prefix);
    const cellW = Math.round(150 * this.scale1) + 20;
    const cellH = Math.round(150 * this.scale1) + 40;
    const spots = this.grid(names.length, cellW, cellH);
    names.forEach((frame, i) => {
      const spot = spots[i];
      if (!spot) return;
      this.objects.push(this.add.image(spot.x, spot.y, 'granja_base', frame).setScale(this.scale1));
      this.label(spot.x, spot.y + 6, frame.slice(prefix.length));
    });
  }

  /** Cada preset de títere aplicado al mismo sprite (la obrera), con sus parámetros por defecto. */
  private showPresets(): void {
    const clips: Record<string, unknown> = {};
    for (const id of PRESET_IDS) clips[id] = { type: 'procedural', preset: id };
    const registry = new AnimationRegistry(
      AnimationsFileSchema.parse({
        characters: { demo: { atlas: 'granja_base', frame: 'ant/obrera', facing: 'left', clips, fallback: PRESET_IDS[0] } },
        stateClips: { demo: { character: 'demo', stateClips: {} } },
      }),
    );
    const cellW = Math.round(150 * this.scale1) + 20;
    const cellH = Math.round(150 * this.scale1) + 40;
    const spots = this.grid(PRESET_IDS.length, cellW, cellH);
    PRESET_IDS.forEach((preset, i) => {
      const spot = spots[i];
      if (!spot) return;
      const make = (): PuppetView => {
        const v = new PuppetView({ scene: this, animator: this.animator, registry }, 'demo', { x: spot.x, y: spot.y, scale: this.scale1 });
        v.playClip(preset);
        return v;
      };
      const entry = { view: make(), finishedFor: 0, rebuild: (): void => undefined };
      entry.rebuild = (): void => {
        entry.view.destroy();
        this.views = this.views.filter((x) => x !== entry.view);
        entry.view = make();
        this.views.push(entry.view);
      };
      this.views.push(entry.view);
      this.presetViews.push(entry);
      this.label(spot.x, spot.y + 6, preset);
    });
  }

  /** Tres filas: sprite oficial con `bob_tilt`, ciclo de fotogramas de `ants_walk` y ciclo de `ants_walk_fiero`. */
  private showWalk(): void {
    const cellW = Math.min(Math.round(150 * this.scale1) + 20, Math.floor((BASE_WIDTH - 20) / ANTS_WITH_WALK.length));
    const rowH = Math.round(150 * this.scale1) + 50;
    const left = (BASE_WIDTH - ANTS_WITH_WALK.length * cellW) / 2 + cellW / 2;
    this.objects.push(
      this.add.text(20, BODY_TOP + 6, t('gallery.walk.procedural'), { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: BG_LABELS[this.bg] }),
      this.add.text(20, BODY_TOP + 6 + rowH + 20, t('gallery.walk.frames'), { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: BG_LABELS[this.bg] }),
      this.add.text(20, BODY_TOP + 6 + 2 * (rowH + 20), t('gallery.walk.fiero'), { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: BG_LABELS[this.bg] }),
    );
    ANTS_WITH_WALK.forEach((id, i) => {
      const x = left + i * cellW;
      const y1 = BODY_TOP + 30 + rowH * 0.8;
      const y2 = y1 + rowH + 20;
      const y3 = y2 + rowH + 20;
      const a = new PuppetView(this.deps(), id, { x, y: y1, scale: this.scale1, phase: i * 0.09 });
      a.playClip('walk');
      const b = new PuppetView(this.deps(), id, { x, y: y2, scale: this.scale1, phase: i * 0.09 });
      b.playClip('walk_frames');
      const c = new PuppetView(this.deps(), id, { x, y: y3, scale: this.scale1, phase: i * 0.09 });
      c.playClip('walk_fiero');
      this.views.push(a, b, c);
      this.label(x, y1 + 6, id);
      this.label(x, y2 + 6, id);
      this.label(x, y3 + 6, id);
    });
  }
}
