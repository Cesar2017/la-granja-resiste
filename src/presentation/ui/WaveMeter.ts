import type Phaser from 'phaser';
import type { SegmentKind, WaveProgress } from '../../game/waves/WaveDirector';
import { t } from '../i18n';

const COLORS: Record<SegmentKind, number> = { wave: 0xf2c230, calm: 0x5a8f4a, mid: 0xd9412b, final: 0xa31d1d, boss: 0x7b3fa0 };
const H = 18;

/** Medidor del guion: un bloque por segmento (calma, oleada, avalancha) que se llena según avanza, más su texto. */
export class WaveMeter {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private key = '';

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly width: number,
    private readonly kinds: readonly SegmentKind[],
  ) {
    this.gfx = scene.add.graphics();
    this.label = scene.add.text(x, y - 18, '', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#fff8dc' }).setOrigin(0, 0.5);
  }

  /** Texto del estado actual (también lo usan las pruebas). */
  static describe(p: WaveProgress, kinds: readonly SegmentKind[]): string {
    if (p.phase === 'done') return t('wave.done');
    if (p.kind === 'mid' || p.kind === 'final' || p.kind === 'boss') return t(`wave.${p.kind}`);
    if (p.kind === 'calm') return t('wave.calm');
    if (p.kind === 'wave') {
      const total = kinds.filter((k) => k === 'wave').length;
      const n = kinds.slice(0, p.index + 1).filter((k) => k === 'wave').length;
      return `${t('wave.wave')} ${n}/${total}`;
    }
    return t('wave.calm');
  }

  update(p: WaveProgress): void {
    const key = `${p.index}/${p.phase}`;
    if (key === this.key) return;
    this.key = key;
    this.label.setText(WaveMeter.describe(p, this.kinds));
    const n = Math.max(1, this.kinds.length);
    const gap = 3;
    const bw = (this.width - gap * (n - 1)) / n;
    const g = this.gfx;
    g.clear();
    this.kinds.forEach((kind, i) => {
      const bx = this.x + i * (bw + gap);
      const done = i < p.index || p.phase === 'done';
      const current = i === p.index && p.phase !== 'done';
      g.fillStyle(0x1d1d1d, 0.9);
      g.fillRect(bx, this.y - H / 2 + 6, bw, H);
      g.fillStyle(COLORS[kind], done ? 0.45 : current ? 1 : 0.8);
      g.fillRect(bx + 1, this.y - H / 2 + 7, bw - 2, H - 2);
      if (done) {
        g.fillStyle(0x000000, 0.35);
        g.fillRect(bx + 1, this.y - H / 2 + 7, bw - 2, H - 2);
      }
      if (current) {
        g.lineStyle(2, 0xffffff, 1);
        g.strokeRect(bx, this.y - H / 2 + 6, bw, H);
      }
    });
  }
}
