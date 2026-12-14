import Phaser from 'phaser';
import { nextLevel } from '../../engine/progression';
import { CONTENT } from '../../game/content/loadContent';
import { toRules } from '../../game/content/schemas/progression';
import type { WinResult } from '../../game/progression/ProgressService';
import type { MatchResult } from '../../game/rules/GameRules';
import { getContent, getUiBlocker } from '../AppContext';
import { gameGroups, startWithAssets } from '../assets/assetGroups';
import { t, tx } from '../i18n';
import { chooseLevel, currentLevel, needsLoadoutChoice } from '../loadoutSource';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton, type Button } from '../ui/Button';
import { bindMenuNavigation } from '../ui/MenuNavigator';
import { SCENES } from './keys';

/** Pantalla de Victoria o Derrota con los resultados (estrellas, tiempo, hormigas derrotadas, migas y granero). */
export class ResultsScene extends Phaser.Scene {
  private closing = false;

  constructor() {
    super(SCENES.results);
  }

  create(data: { result: MatchResult; levelId?: string | null; progress?: WinResult | null }): void {
    this.closing = false;
    const r = data.result;
    const won = r.outcome === 'won';
    getUiBlocker(this).set('results', { x: 0, y: 0, width: BASE_WIDTH, height: BASE_HEIGHT });
    this.add.rectangle(BASE_WIDTH / 2, BASE_HEIGHT / 2, BASE_WIDTH, BASE_HEIGHT, won ? 0x10300c : 0x300c0c, 0.78).setInteractive();
    this.add
      .text(BASE_WIDTH / 2, 130, t(won ? 'result.won.title' : 'result.lost.title'), { fontFamily: 'system-ui, sans-serif', fontSize: '56px', fontStyle: 'bold', color: won ? '#fff3b0' : '#ffb3a0' })
      .setOrigin(0.5);
    const stars = this.add.text(BASE_WIDTH / 2, 230, '☆ ☆ ☆', { fontFamily: 'system-ui, sans-serif', fontSize: '88px', color: '#ffd23f' }).setOrigin(0.5);
    const minutes = Math.floor(r.time / 60);
    const seconds = Math.floor(r.time % 60);
    const rows: Array<[string, string]> = [
      [t('result.time'), `${minutes}:${String(seconds).padStart(2, '0')}`],
      [t('result.defeated'), String(r.antsDefeated)],
      [t('result.crumbs'), String(r.crumbsCollected)],
      [t('result.granary'), `${Math.ceil(r.granaryHp)} / ${r.granaryMax}`],
    ];
    rows.forEach(([k, v], i) => {
      const y = 330 + i * 40;
      this.add.text(BASE_WIDTH / 2 - 20, y, k, { fontFamily: 'system-ui, sans-serif', fontSize: '26px', color: '#fff8dc' }).setOrigin(1, 0.5);
      this.add.text(BASE_WIDTH / 2 + 20, y, v, { fontFamily: 'system-ui, sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#ffe14d' }).setOrigin(0, 0.5);
    });
    // «¡Nueva planta!»: lo que desbloqueó esta victoria (solo la primera vez que se gana un nivel) y los logros nuevos.
    const unlock = data.progress?.newlyUnlocked;
    const names = unlock ? [...unlock.defenses.map((id) => tx(`defense.${id}.name`)), ...unlock.abilities.map((id) => tx(`ability.${id}.name`))] : [];
    if (names.length > 0) {
      this.add.text(BASE_WIDTH / 2, 484, tx('result.new_items', { names: names.join(', ') }), { fontFamily: 'system-ui, sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#b6f58c', align: 'center', wordWrap: { width: 1000 } }).setOrigin(0.5);
    }
    const earned = data.progress?.newAchievements ?? [];
    if (earned.length > 0) {
      this.add.text(BASE_WIDTH / 2, 522, tx('result.new_achievements', { names: earned.map((id) => tx(`achievement.${id}.name`)).join(', ') }), { fontFamily: 'system-ui, sans-serif', fontSize: '20px', color: '#ffd23f', align: 'center', wordWrap: { width: 1000 } }).setOrigin(0.5);
    }
    const following = won && data.levelId ? nextLevel(toRules(getContent(this).get(CONTENT.progression)), data.levelId) : null;
    const items: Button[] = [
      createButton(this, BASE_WIDTH / 2 - 160, 580, t('result.retry'), () => this.go('retry'), { width: 280, height: 64, fontSize: 28 }),
      createButton(this, BASE_WIDTH / 2 + 160, 580, t('result.menu'), () => this.go('menu'), { width: 280, height: 64, fontSize: 28 }),
    ];
    if (following) items.push(createButton(this, BASE_WIDTH / 2, 660, t('result.next'), () => this.go('next', following), { width: 320, height: 56, fontSize: 26 }));
    // Mando o teclado: tras ganar, el foco empieza en «Siguiente nivel».
    bindMenuNavigation(this, items, { initial: following ? items.length - 1 : 0 });

    // Las estrellas se encienden una a una.
    for (let i = 1; i <= r.stars; i++) {
      this.time.delayedCall(350 * i, () => {
        stars.setText(['★', '★', '★'].map((s, j) => (j < i ? s : '☆')).join(' '));
        this.tweens.add({ targets: stars, scale: { from: 1.25, to: 1 }, duration: 220 });
      });
    }
    this.events.once('shutdown', () => getUiBlocker(this).remove('results'));
  }

  private go(where: 'retry' | 'menu' | 'next', levelId?: string): void {
    if (this.closing) return;
    this.closing = true;
    this.scene.stop(SCENES.hud);
    this.scene.stop(SCENES.game);
    this.scene.stop();
    if (where === 'next' && levelId) chooseLevel(this, levelId);
    if (where === 'menu') this.scene.start(SCENES.mainMenu);
    else startWithAssets(this, needsLoadoutChoice(currentLevel(this)) ? SCENES.loadout : SCENES.game, gameGroups());
  }
}
