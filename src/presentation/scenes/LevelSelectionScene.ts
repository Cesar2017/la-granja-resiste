import Phaser from 'phaser';
import { totalStars } from '../../engine/progression';
import { CONTENT } from '../../game/content/loadContent';
import { PROGRESS_SERVICE, getContent, getCore } from '../AppContext';
import { gameGroups, startWithAssets } from '../assets/assetGroups';
import { t, tx } from '../i18n';
import { chooseLevel, currentLevel, needsLoadoutChoice } from '../loadoutSource';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton, type Button } from '../ui/Button';
import { bindMenuNavigation } from '../ui/MenuNavigator';
import { SCENES } from './keys';

const CARD_W = 220;
const CARD_H = 320;
const GAP = 16;
const FONT = 'system-ui, sans-serif';

/** Pantalla de niveles: tarjetas con candado, estrellas y mejor tiempo; dificultad y logros ganados. */
export class LevelSelectionScene extends Phaser.Scene {
  private difficultyLabel: Phaser.GameObjects.Text | null = null;

  constructor() {
    super(SCENES.levelSelection);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x2f5a28);
    const content = getContent(this);
    const progress = getCore(this).services.get(PROGRESS_SERVICE);
    const state = progress.current;
    const order = content.get(CONTENT.progression).levelOrder;
    this.add.text(BASE_WIDTH / 2, 70, t('levels.title'), { fontFamily: FONT, fontSize: '48px', fontStyle: 'bold', color: '#fff3b0' }).setOrigin(0.5);
    this.add
      .text(BASE_WIDTH / 2, 120, tx('levels.summary', { stars: totalStars(state), max: order.length * 3, achievements: progress.achievements.length, total: content.get(CONTENT.achievements).length }), { fontFamily: FONT, fontSize: '22px', color: '#e8f5c8' })
      .setOrigin(0.5);

    const left = (BASE_WIDTH - (order.length * CARD_W + (order.length - 1) * GAP)) / 2 + CARD_W / 2;
    const items: Button[] = [];
    order.forEach((levelId, i) => {
      const b = this.card(levelId, i + 1, left + i * (CARD_W + GAP), 400, progress.isLevelUnlocked(levelId));
      if (b) items.push(b);
    });
    const levels = items.length;

    this.difficultyLabel = null;
    items.push(createButton(this, BASE_WIDTH / 2 - 260, BASE_HEIGHT - 70, '', () => this.cycleDifficulty(), { width: 360, height: 52, fontSize: 22 }));
    this.difficultyLabel = this.add.text(BASE_WIDTH / 2 - 260, BASE_HEIGHT - 70, '', { fontFamily: FONT, fontSize: '22px', color: '#fff8dc' }).setOrigin(0.5);
    this.refreshDifficulty();
    items.push(createButton(this, BASE_WIDTH / 2 + 260, BASE_HEIGHT - 70, t('levels.back'), () => this.scene.start(SCENES.mainMenu), { width: 280, height: 52, fontSize: 22 }));
    // Mando o teclado: recorre los niveles abiertos (empieza en el último), la dificultad y «Volver»; B vuelve al menú.
    bindMenuNavigation(this, items, { initial: Math.max(0, levels - 1), onCancel: () => this.scene.start(SCENES.mainMenu) });
  }

  private card(levelId: string, n: number, x: number, y: number, unlocked: boolean): Button | null {
    const progress = getCore(this).services.get(PROGRESS_SERVICE);
    const stars = progress.current.stars[levelId] ?? 0;
    const record = progress.current.records[levelId];
    this.add.rectangle(x, y, CARD_W, CARD_H, unlocked ? 0x3d7a2a : 0x2a3a26).setStrokeStyle(4, unlocked ? 0xf2e6a0 : 0x55644f);
    this.add.text(x, y - 130, String(n), { fontFamily: FONT, fontSize: '56px', fontStyle: 'bold', color: unlocked ? '#fff3b0' : '#778270' }).setOrigin(0.5);
    this.add.text(x, y - 60, tx(`scenario.${levelId}.name`), { fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: unlocked ? '#fff8dc' : '#778270', align: 'center', wordWrap: { width: CARD_W - 24 } }).setOrigin(0.5);
    if (!unlocked) {
      this.add.text(x, y + 30, t('levels.locked'), { fontFamily: FONT, fontSize: '24px', color: '#a0a99a' }).setOrigin(0.5);
      return null;
    }
    this.add.text(x, y + 20, [0, 1, 2].map((s) => (s < stars ? '★' : '☆')).join(' '), { fontFamily: FONT, fontSize: '44px', color: '#ffd23f' }).setOrigin(0.5);
    const best = record?.bestTime;
    const line = best === undefined ? t('levels.new') : tx('levels.best', { time: `${Math.floor(best / 60)}:${String(Math.floor(best % 60)).padStart(2, '0')}` });
    this.add.text(x, y + 75, line, { fontFamily: FONT, fontSize: '20px', color: '#e8f5c8' }).setOrigin(0.5);
    return createButton(this, x, y + 125, t(stars > 0 ? 'levels.replay' : 'levels.play'), () => this.play(levelId), { width: CARD_W - 40, height: 44, fontSize: 22 });
  }

  private play(levelId: string): void {
    chooseLevel(this, levelId);
    startWithAssets(this, needsLoadoutChoice(currentLevel(this)) ? SCENES.loadout : SCENES.game, gameGroups());
  }

  private cycleDifficulty(): void {
    const list = getContent(this).get(CONTENT.difficulty);
    const progress = getCore(this).services.get(PROGRESS_SERVICE);
    const i = list.findIndex((d) => d.id === progress.difficulty);
    const next = list[(i + 1) % list.length];
    if (!next) return;
    void progress.setDifficulty(next.id).then(() => this.refreshDifficulty());
  }

  private refreshDifficulty(): void {
    const progress = getCore(this).services.get(PROGRESS_SERVICE);
    this.difficultyLabel?.setText(tx('levels.difficulty', { name: tx(`difficulty.${progress.difficulty}.name`) }));
  }
}
