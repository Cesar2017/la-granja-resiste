import Phaser from 'phaser';
import { CONTENT } from '../../game/content/loadContent';
import { CONTEXTS } from '../../game/input/farm-actions';
import { sanitizeLoadout } from '../../game/levels/loadout';
import { getAnimations, getContent, getInput } from '../AppContext';
import { t, type TextKey } from '../i18n';
import { currentLevel, saveLoadout, savedLoadout } from '../loadoutSource';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton } from '../ui/Button';
import { bindMenuNavigation, type Focusable } from '../ui/MenuNavigator';
import { SCENES } from './keys';

const FONT = 'system-ui, sans-serif';
const COLS = 8;
const CARD_W = 140;
const CARD_H = 128;
const GAP = 10;
const TOP = 128;

interface Card {
  readonly defId: string;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly badge: Phaser.GameObjects.Text;
}

/**
 * Pantalla previa al nivel: el jugador elige con qué objetos jugar (como máximo `loadoutSize` del nivel, hoy 7) de la
 * cartera que ofrece el nivel. El orden de elección es el orden de las ranuras (teclas 1–7). Se guarda en los ajustes.
 */
export class LoadoutScene extends Phaser.Scene {
  private chosen: string[] = [];
  private cards: Card[] = [];
  private counter!: Phaser.GameObjects.Text;
  private info!: Phaser.GameObjects.Text;
  private stats!: Phaser.GameObjects.Text;
  private notice!: Phaser.GameObjects.Text;
  private startButtonBg: Phaser.GameObjects.GameObject | null = null;
  private max = 1;
  private levelId = '';
  private starting = false;

  constructor() {
    super(SCENES.loadout);
  }

  create(): void {
    this.starting = false;
    this.cards = [];
    const level = currentLevel(this);
    if (!level) {
      this.scene.start(SCENES.game);
      return;
    }
    this.levelId = level.id;
    this.max = level.loadoutSize ?? level.defenses.length;
    this.chosen = sanitizeLoadout(level.defenses, savedLoadout(this, level.id), this.max);
    this.cameras.main.setBackgroundColor(0x2f5a28);
    this.add.text(BASE_WIDTH / 2, 38, t('loadout.title'), { fontFamily: FONT, fontSize: '44px', fontStyle: 'bold', color: '#fff3b0' }).setOrigin(0.5);
    this.counter = this.add.text(BASE_WIDTH / 2, 86, '', { fontFamily: FONT, fontSize: '24px', color: '#e8f5c8' }).setOrigin(0.5);

    const defs = getContent(this).get(CONTENT.defenses);
    const registry = getAnimations(this);
    const x0 = (BASE_WIDTH - (COLS * CARD_W + (COLS - 1) * GAP)) / 2 + CARD_W / 2;
    level.defenses.forEach((defId, i) => {
      const def = defs.find((d) => d.id === defId);
      if (!def) return;
      const cx = x0 + (i % COLS) * (CARD_W + GAP);
      const cy = TOP + CARD_H / 2 + Math.floor(i / COLS) * (CARD_H + GAP);
      const bg = this.add.rectangle(cx, cy, CARD_W, CARD_H, 0x1d3a18, 0.92).setStrokeStyle(3, 0xf2e6a0, 0.5).setInteractive({ useHandCursor: true });
      const ch = registry.character(registry.characterKeyOf(defId));
      const frame = this.textures.getFrame(ch.atlas, ch.frame);
      const scale = ch.atlas === 'granja_base' ? 0.42 : Math.min(0.62, (CARD_W - 16) / frame.width);
      this.add.image(cx, cy + 26, ch.atlas, ch.frame).setScale(scale);
      this.add.text(cx, cy + CARD_H / 2 - 4, t(`defense.${defId}.name` as TextKey), { fontFamily: FONT, fontSize: '13px', color: '#fff8dc', align: 'center', wordWrap: { width: CARD_W - 8 } }).setOrigin(0.5, 1);
      this.add.text(cx + CARD_W / 2 - 8, cy - CARD_H / 2 + 6, String(def.cost), { fontFamily: FONT, fontSize: '16px', color: '#ffe14d', fontStyle: 'bold' }).setOrigin(1, 0);
      const badge = this.add.text(cx - CARD_W / 2 + 8, cy - CARD_H / 2 + 6, '', { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '15px', color: '#ffffff', backgroundColor: '#2e7d32', padding: { x: 5, y: 1 } });
      bg.on('pointerover', () => this.describe(defId));
      bg.on('pointerdown', () => this.toggle(defId));
      this.cards.push({ defId, bg, badge });
    });

    const panelY = TOP + 3 * (CARD_H + GAP) + 6;
    this.add.rectangle(BASE_WIDTH / 2, panelY + 38, BASE_WIDTH - 80, 76, 0x1d3a18, 0.9).setStrokeStyle(2, 0xf2e6a0, 0.5);
    this.info = this.add.text(60, panelY + 6, '', { fontFamily: FONT, fontSize: '19px', color: '#fff8dc', wordWrap: { width: BASE_WIDTH - 120 } });
    this.stats = this.add.text(60, panelY + 52, '', { fontFamily: FONT, fontSize: '16px', color: '#ffe14d' });
    this.notice = this.add.text(BASE_WIDTH / 2, panelY - 12, '', { fontFamily: FONT, fontSize: '17px', color: '#ffffff', backgroundColor: '#8a1c1cdd', padding: { x: 8, y: 3 } }).setOrigin(0.5).setVisible(false);

    const back = createButton(this, 150, BASE_HEIGHT - 30, t('loadout.back'), () => this.scene.start(SCENES.mainMenu), { width: 220, height: 44, fontSize: 22 });
    const start = createButton(this, BASE_WIDTH - 190, BASE_HEIGHT - 30, t('loadout.start'), () => this.start(), { width: 320, height: 44, fontSize: 24 });
    this.startButtonBg = start.objects[0] ?? null;
    const hint = this.add.text(BASE_WIDTH / 2, BASE_HEIGHT - 30, t('loadout.hint'), { fontFamily: FONT, fontSize: '15px', color: '#c5e1a5' }).setOrigin(0.5);

    const input = getInput(this);
    input.stack.reset([CONTEXTS.mainMenu]);
    const showHint = (d: string): void => void hint.setText(t(d === 'gamepad' ? 'loadout.hint.pad' : 'loadout.hint'));
    showHint(input.manager.activeDevice);
    this.events.once('shutdown', input.manager.onDeviceChanged(showHint));
    // Mando o teclado: las flechas recorren las tarjetas (A o Intro las marca) y bajan hasta «Volver» y «Comenzar».
    const mark = this.add.rectangle(0, 0, CARD_W + 10, CARD_H + 10).setStrokeStyle(6, 0xffffff).setVisible(false).setDepth(5);
    let markedAt: string | null = null;
    const focusables: Focusable[] = this.cards.map((c) => ({
      activate: () => this.toggle(c.defId),
      focus: (on: boolean) => {
        if (on) {
          markedAt = c.defId;
          mark.setPosition(c.bg.x, c.bg.y).setVisible(true);
          this.describe(c.defId);
        } else if (markedAt === c.defId) {
          markedAt = null;
          mark.setVisible(false);
        }
      },
    }));
    bindMenuNavigation(this, [...focusables, back, start], { columns: COLS, onCancel: () => this.scene.start(SCENES.mainMenu) });
    this.refresh();
    const first = this.chosen[0] ?? level.defenses[0];
    if (first) this.describe(first);
    // Gancho de pruebas (solo con ?test=1): permite elegir sin clics ciegos.
    if (new URLSearchParams(window.location.search).get('test') === '1') {
      (window as unknown as Record<string, unknown>)['__LGR_LOADOUT__'] = {
        chosen: () => [...this.chosen],
        toggle: (id: string) => this.toggle(id),
        cardCenter: (id: string) => {
          const c = this.cards.find((k) => k.defId === id);
          return c ? { x: c.bg.x, y: c.bg.y } : null;
        },
        max: () => this.max,
      };
    }
  }

  private toggle(defId: string): void {
    this.describe(defId);
    const at = this.chosen.indexOf(defId);
    if (at >= 0) {
      this.chosen.splice(at, 1);
    } else if (this.chosen.length >= this.max) {
      this.flash(t('loadout.full'));
      return;
    } else {
      this.chosen.push(defId);
    }
    this.refresh();
  }

  private refresh(): void {
    this.counter.setText(`${t('loadout.counter')} ${this.chosen.length} / ${this.max}`);
    for (const c of this.cards) {
      const n = this.chosen.indexOf(c.defId);
      c.bg.setStrokeStyle(n >= 0 ? 5 : 3, n >= 0 ? 0x7fe36a : 0xf2e6a0, n >= 0 ? 1 : 0.5);
      c.bg.setFillStyle(n >= 0 ? 0x2c5a24 : 0x1d3a18, 0.92);
      c.badge.setText(n >= 0 ? String(n + 1) : '').setVisible(n >= 0);
    }
    (this.startButtonBg as Phaser.GameObjects.Rectangle | null)?.setAlpha(this.chosen.length > 0 ? 1 : 0.45);
  }

  private describe(defId: string): void {
    const def = getContent(this).get(CONTENT.defenses).find((d) => d.id === defId);
    this.info.setText(`${t(`defense.${defId}.name` as TextKey)}: ${t(`defense.${defId}.description` as TextKey)}`);
    if (!def) return;
    const parts = [`${t('loadout.stat.cost')} ${def.cost}`];
    if (def.health !== undefined) parts.push(`${t('loadout.stat.health')} ${def.health}`);
    if (def.armor > 0) parts.push(`${t('loadout.stat.armor')} ${Math.round(def.armor * 100)} %`);
    this.stats.setText(parts.join('  ·  '));
  }

  private flash(text: string): void {
    this.notice.setText(text).setVisible(true);
    this.time.delayedCall(1800, () => this.notice.setVisible(false));
  }

  private start(): void {
    if (this.starting) return;
    if (this.chosen.length === 0) {
      this.flash(t('loadout.empty'));
      return;
    }
    this.starting = true;
    saveLoadout(this, this.levelId, this.chosen);
    this.scene.start(SCENES.game, { loadout: [...this.chosen] });
  }
}
