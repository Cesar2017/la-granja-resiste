import Phaser from 'phaser';
import { entriesOf, groupsLoaded } from '../assets/assetGroups';
import { t } from '../i18n';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { SCENES } from './keys';

interface LoadingData {
  readonly target: string;
  readonly groups: readonly string[];
  readonly data?: object;
}

const BAR_W = 520;

/** Carga los grupos de imágenes pedidos con una barra de progreso y después entra a la escena de destino. */
export class LoadingScene extends Phaser.Scene {
  private params: LoadingData = { target: SCENES.mainMenu, groups: [] };

  constructor() {
    super(SCENES.loading);
  }

  init(data: LoadingData): void {
    this.params = data;
  }

  preload(): void {
    this.cameras.main.setBackgroundColor(0x2f5a28);
    this.add.text(BASE_WIDTH / 2, BASE_HEIGHT / 2 - 50, t('loading.title'), { fontFamily: 'system-ui, sans-serif', fontSize: '36px', color: '#fff3b0' }).setOrigin(0.5);
    this.add.rectangle(BASE_WIDTH / 2, BASE_HEIGHT / 2 + 10, BAR_W + 8, 30, 0x1d3a18).setStrokeStyle(3, 0xf2e6a0);
    const fill = this.add.rectangle(BASE_WIDTH / 2 - BAR_W / 2, BASE_HEIGHT / 2 + 10, 1, 22, 0xffe14d).setOrigin(0, 0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => fill.setSize(Math.max(1, BAR_W * p), 22));
    this.load.setBaseURL(import.meta.env.BASE_URL);
    for (const e of entriesOf(this.params.groups)) {
      if (this.textures.exists(e.key)) continue;
      if (e.type === 'atlas' && e.atlasJson) this.load.atlas(e.key, e.url, e.atlasJson);
      else if (e.type === 'image') this.load.image(e.key, e.url);
    }
  }

  create(): void {
    if (!groupsLoaded(this, this.params.groups)) this.add.text(BASE_WIDTH / 2, BASE_HEIGHT / 2 + 70, t('loading.failed'), { fontFamily: 'system-ui, sans-serif', fontSize: '22px', color: '#ff8a80' }).setOrigin(0.5);
    this.scene.start(this.params.target, this.params.data);
  }
}
