import Phaser from 'phaser';
import { COLORBLIND_MODES, TEXT_SCALES, nextOf } from '../../engine/input';
import type { Settings } from '../../game/settings';
import { reapplyColorblind } from '../accessibility';
import { PROGRESS_SERVICE, SETTINGS_SERVICE, getCore } from '../AppContext';
import { t, tx } from '../i18n';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton, type Button } from '../ui/Button';
import { bindMenuNavigation } from '../ui/MenuNavigator';
import { SCENES } from './keys';

type Flag = 'reduceCameraMotion' | 'antEyeCamera' | 'leftHanded';

/** Opciones de accesibilidad que se pueden activar o no (en el orden en que se muestran). */
const FLAGS: ReadonlyArray<{ readonly key: Flag; readonly label: Parameters<typeof t>[0]; readonly hint: Parameters<typeof t>[0] }> = [
  { key: 'reduceCameraMotion', label: 'settings.reduce_motion', hint: 'settings.reduce_motion.hint' },
  { key: 'antEyeCamera', label: 'settings.ant_eye', hint: 'settings.ant_eye.hint' },
  { key: 'leftHanded', label: 'settings.left_handed', hint: 'settings.left_handed.hint' },
];

const FONT = 'system-ui, sans-serif';

/** Pantalla de ajustes (Fase 11): accesibilidad y reinicio del avance. El audio no se muestra (aún no hay sonido). */
export class SettingsScene extends Phaser.Scene {
  private resetArmed = false;
  private resetLabel: Phaser.GameObjects.Text | null = null;

  constructor() {
    super(SCENES.settings);
  }

  create(): void {
    this.resetArmed = false;
    this.cameras.main.setBackgroundColor(0x2f5a28);
    this.add.text(BASE_WIDTH / 2, 70, t('settings.title'), { fontFamily: FONT, fontSize: '48px', fontStyle: 'bold', color: '#fff3b0' }).setOrigin(0.5);
    this.add.text(BASE_WIDTH / 2, 130, t('settings.accessibility'), { fontFamily: FONT, fontSize: '26px', color: '#e8f5c8' }).setOrigin(0.5);

    const store = getCore(this).services.get(SETTINGS_SERVICE);
    const items: Button[] = [];
    FLAGS.forEach((f, i) => {
      const y = 190 + i * 76;
      this.add.text(260, y - 14, t(f.label), { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#fff8dc' }).setOrigin(0, 0.5);
      // Las pistas no crecen con el tamaño del texto (`make` no pasa por el filtro): así no se pisan con la fila siguiente.
      this.make.text({ x: 260, y: y + 18, text: t(f.hint), style: { fontFamily: FONT, fontSize: '18px', color: '#c5e1a5', wordWrap: { width: 640 } }, origin: { x: 0, y: 0.5 } });
      const label = (): string => (store.current.accessibility[f.key] ? t('settings.on') : t('settings.off'));
      const btn = createButton(this, 1000, y, label(), () => {
        const next: Settings = { ...store.current, accessibility: { ...store.current.accessibility, [f.key]: !store.current.accessibility[f.key] } };
        void store.save(next).catch(() => undefined);
        // El valor en memoria cambia al guardar; se muestra el esperado sin esperar al almacenamiento.
        text.setText(next.accessibility[f.key] ? t('settings.on') : t('settings.off'));
      }, { width: 160, height: 52, fontSize: 24 });
      const text = btn.objects[1] as Phaser.GameObjects.Text;
      items.push(btn);
    });

    // Filas de «cambiar»: pulsar pasa al siguiente valor de la lista.
    const cycle = <K extends 'textScale' | 'colorblind'>(y: number, label: Parameters<typeof t>[0], key: K, values: readonly Settings['accessibility'][K][], onChange: () => void): void => {
      this.add.text(260, y, t(label), { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#fff8dc' }).setOrigin(0, 0.5);
      const name = (v: string): string => tx(`settings.${key}.${v}`);
      const btn = createButton(this, 1000, y, name(store.current.accessibility[key]), () => {
        const next = nextOf(values, store.current.accessibility[key]);
        (btn.objects[1] as Phaser.GameObjects.Text).setText(name(next));
        // El cambio se aplica cuando el valor ya está guardado en memoria.
        void store.save({ ...store.current, accessibility: { ...store.current.accessibility, [key]: next } }).then(onChange).catch(() => undefined);
      }, { width: 300, height: 52, fontSize: 22 });
      items.push(btn);
    };
    cycle(430, 'settings.text_scale', 'textScale', TEXT_SCALES, () => this.scene.restart());
    cycle(500, 'settings.colorblind', 'colorblind', COLORBLIND_MODES, () => reapplyColorblind(this.game, store));

    items.push(createButton(this, BASE_WIDTH / 2, 565, t('settings.controls'), () => this.scene.start(SCENES.controls), { width: 520, height: 52, fontSize: 22 }));
    // Volver a ver el tutorial del primer nivel.
    const again = createButton(this, BASE_WIDTH / 2, 625, t('settings.tutorial'), () => {
      void store.save({ ...store.current, tutorial: { done: false } }).catch(() => undefined);
      (again.objects[1] as Phaser.GameObjects.Text).setText(t('settings.tutorial.done'));
    }, { width: 520, height: 52, fontSize: 22 });
    items.push(again);
    // Reiniciar el avance pide una segunda pulsación (es irreversible).
    const reset = createButton(this, BASE_WIDTH / 2 - 260, BASE_HEIGHT - 40, t('settings.reset'), () => this.reset(), { width: 400, height: 52, fontSize: 22 });
    this.resetLabel = reset.objects[1] as Phaser.GameObjects.Text;
    items.push(reset);
    items.push(createButton(this, BASE_WIDTH / 2 + 260, BASE_HEIGHT - 40, t('levels.back'), () => this.scene.start(SCENES.mainMenu), { width: 280, height: 52, fontSize: 22 }));
    bindMenuNavigation(this, items, { onCancel: () => this.scene.start(SCENES.mainMenu) });
  }

  private reset(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.resetLabel?.setText(t('settings.reset.confirm'));
      return;
    }
    this.resetArmed = false;
    this.resetLabel?.setText(t('settings.reset.done'));
    void getCore(this).services.get(PROGRESS_SERVICE).reset().catch(() => undefined);
  }
}
