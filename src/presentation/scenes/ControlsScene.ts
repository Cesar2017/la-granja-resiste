import Phaser from 'phaser';
import { PAD_BUTTONS } from '../../engine/input';
import { controlLabel, isReservedKey } from '../controlLabels';
import { INPUT_SERVICE, SETTINGS_SERVICE, getCore } from '../AppContext';
import { t, tx } from '../i18n';
import { BASE_HEIGHT, BASE_WIDTH } from '../projection/boardLayout';
import { createButton, type Button } from '../ui/Button';
import { bindMenuNavigation } from '../ui/MenuNavigator';
import { SCENES } from './keys';

type Mode = 'keyboard' | 'pad';

interface Row {
  readonly action: string;
  readonly slot: number;
  readonly label: string;
}

const FONT = 'system-ui, sans-serif';
const GENERAL = ['PAUSE', 'CAMERA_SWITCH', 'CONFIRM', 'CANCEL', 'REMOVE_OBJECT', 'GRID_UP', 'GRID_DOWN', 'GRID_LEFT', 'GRID_RIGHT'] as const;
const PAD_GENERAL = ['CONFIRM', 'CANCEL', 'PAUSE', 'CAMERA_SWITCH', 'REMOVE_OBJECT', 'GRID_UP', 'GRID_DOWN', 'GRID_LEFT', 'GRID_RIGHT'] as const;

/** Filas del teclado: acciones sueltas (primera tecla), las 7 ranuras de objetos y los 6 poderes. */
function keyboardRows(): Row[] {
  const out: Row[] = GENERAL.map((a) => ({ action: a, slot: 0, label: tx(`controls.${a}`) }));
  for (let i = 0; i < 7; i++) out.push({ action: 'SELECT_OBJECT', slot: i, label: tx('controls.object', { n: i + 1 }) });
  for (let i = 0; i < 6; i++) out.push({ action: 'SELECT_ABILITY', slot: i, label: tx('controls.power', { n: i + 1 }) });
  return out;
}

/** Posiciones de los controles de mando (`Pad:*`) dentro de la lista de una acción. */
function padSlots(controls: readonly string[] | undefined): number[] {
  const out: number[] = [];
  (controls ?? []).forEach((c, i) => c.startsWith('Pad:') && out.push(i));
  return out;
}

/** Reasignación de teclas y de botones del mando (Fase 11): elige una fila y pulsa la tecla o el botón nuevo. */
export class ControlsScene extends Phaser.Scene {
  private mode: Mode = 'keyboard';
  private capturing: { row: Row; text: Phaser.GameObjects.Text } | null = null;
  /** Botones del mando que ya estaban pulsados al empezar la captura (hasta que se suelten no cuentan). */
  private heldAtStart = new Set<number>();
  /** Tras capturar con el mando, la navegación espera a que se suelten los botones (si no, A volvería a abrir la captura). */
  private navBlocked = false;
  private status: Phaser.GameObjects.Text | null = null;
  private texts = new Map<Row, Phaser.GameObjects.Text>();
  private rowObjects: Phaser.GameObjects.GameObject[] = [];
  private offNav: (() => void) | null = null;
  private fixed: Button[] = [];

  constructor() {
    super(SCENES.controls);
  }

  create(): void {
    this.capturing = null;
    this.navBlocked = false;
    this.fixed = [];
    this.cameras.main.setBackgroundColor(0x2f5a28);
    this.add.text(BASE_WIDTH / 2, 50, t('controls.title'), { fontFamily: FONT, fontSize: '44px', fontStyle: 'bold', color: '#fff3b0' }).setOrigin(0.5);
    this.fixed.push(
      createButton(this, 140, 50, t('controls.tab.keyboard'), () => this.setMode('keyboard'), { width: 200, height: 40, fontSize: 20 }),
      createButton(this, 360, 50, t('controls.tab.pad'), () => this.setMode('pad'), { width: 200, height: 40, fontSize: 20 }),
    );
    this.status = this.add.text(BASE_WIDTH / 2, BASE_HEIGHT - 95, '', { fontFamily: FONT, fontSize: '22px', color: '#ffd23f' }).setOrigin(0.5);
    this.fixed.push(
      createButton(this, BASE_WIDTH / 2 - 260, BASE_HEIGHT - 55, t('controls.reset'), () => this.resetAll(), { width: 340, height: 48, fontSize: 22 }),
      createButton(this, BASE_WIDTH / 2 + 260, BASE_HEIGHT - 55, t('controls.back'), () => this.scene.start(SCENES.settings), { width: 280, height: 48, fontSize: 22 }),
    );
    this.mode = 'keyboard';
    this.buildRows();

    window.addEventListener('keydown', this.onKey, true);
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', this.onKey, true);
      this.offNav?.();
    });
  }

  override update(): void {
    const pressed = this.padPressed();
    if (this.capturing && this.mode === 'pad') {
      const fresh = [...pressed].find((i) => !this.heldAtStart.has(i));
      for (const i of [...this.heldAtStart]) if (!pressed.has(i)) this.heldAtStart.delete(i);
      if (fresh !== undefined) this.finishPadCapture(fresh);
    }
    if (this.navBlocked && !this.capturing && pressed.size === 0) this.navBlocked = false;
  }

  private setMode(mode: Mode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.capturing = null;
    this.status?.setText('');
    this.buildRows();
  }

  private rows(): Row[] {
    if (this.mode === 'keyboard') return keyboardRows();
    const profile = getCore(this).services.get(INPUT_SERVICE).profile.effective;
    const pad = (action: string, k: number, label: string): Row => ({ action, slot: padSlots(profile[action])[k] ?? -1, label });
    return [
      ...PAD_GENERAL.map((a) => pad(a, 0, tx(`controls.pad.${a}`))),
      pad('SELECT_OBJECT', 0, t('controls.pad.prev_object')),
      pad('SELECT_OBJECT', 1, t('controls.pad.next_object')),
      ...[0, 1, 2, 3].map((k) => pad('SELECT_ABILITY', k, tx('controls.power', { n: k + 1 }))),
    ].filter((r) => r.slot >= 0);
  }

  /** Dibuja las filas del modo actual y vuelve a enganchar la navegación con mando. */
  private buildRows(): void {
    this.rowObjects.forEach((o) => o.destroy());
    this.rowObjects = [];
    this.texts = new Map();
    const hint = this.add.text(BASE_WIDTH / 2, 100, t(this.mode === 'keyboard' ? 'controls.hint' : 'controls.hint.pad'), { fontFamily: FONT, fontSize: '20px', color: '#e8f5c8' }).setOrigin(0.5);
    this.rowObjects.push(hint);
    const all = this.rows();
    const perColumn = Math.ceil(all.length / 2);
    const buttons: Button[] = [];
    all.forEach((row, i) => {
      const col = Math.floor(i / perColumn);
      const x = 70 + col * 600;
      const y = 150 + (i % perColumn) * 44;
      const label = this.add.text(x, y, row.label, { fontFamily: FONT, fontSize: '22px', color: '#fff8dc' }).setOrigin(0, 0.5);
      const btn = createButton(this, x + 440, y, this.keyOf(row), () => this.startCapture(row), { width: 150, height: 36, fontSize: 20 });
      this.rowObjects.push(label, ...btn.objects);
      this.texts.set(row, btn.objects[1] as Phaser.GameObjects.Text);
      buttons.push(btn);
    });
    this.offNav?.();
    const [tabKeyboard, tabPad, reset, back] = this.fixed;
    const items = [...(tabKeyboard && tabPad ? [tabKeyboard, tabPad] : []), ...buttons, ...(reset && back ? [reset, back] : [])];
    this.offNav = bindMenuNavigation(this, items, { initial: 2, isPaused: () => this.capturing !== null || this.navBlocked, onCancel: () => this.scene.start(SCENES.settings) });
  }

  private keyOf(row: Row): string {
    const control = getCore(this).services.get(INPUT_SERVICE).profile.effective[row.action]?.[row.slot];
    return control ? controlLabel(control) : '—';
  }

  private startCapture(row: Row): void {
    const text = this.texts.get(row);
    if (!text) return;
    if (this.capturing) this.capturing.text.setText(this.keyOf(this.capturing.row));
    this.capturing = { row, text };
    this.heldAtStart = this.padPressed();
    text.setText(t('controls.press'));
    this.status?.setText('');
  }

  /** Botones del mando pulsados ahora (índices del mapeo estándar). */
  private padPressed(): Set<number> {
    const out = new Set<number>();
    if (typeof navigator.getGamepads !== 'function') return out;
    const pad = Array.from(navigator.getGamepads()).find((p) => p?.connected && p.mapping === 'standard');
    pad?.buttons.forEach((b, i) => (b.pressed || b.value > 0.5) && i < PAD_BUTTONS.length && out.add(i));
    return out;
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    const cap = this.capturing;
    if (!cap) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') {
      cap.text.setText(this.keyOf(cap.row));
      this.capturing = null;
      return;
    }
    if (this.mode === 'pad' || isReservedKey(e.code)) return;
    this.apply(cap, `Key:${e.code}`);
  };

  private finishPadCapture(index: number): void {
    const cap = this.capturing;
    const name = PAD_BUTTONS[index];
    if (!cap || !name) return;
    this.navBlocked = true;
    this.apply(cap, `Pad:${name}`);
  }

  /** Intenta asignar `control` a la fila; si choca con otra acción lo dice y no cambia nada. */
  private apply(cap: { row: Row; text: Phaser.GameObjects.Text }, control: string): void {
    const input = getCore(this).services.get(INPUT_SERVICE);
    const other = input.profile.conflictWith(cap.row.action, control);
    const result = input.profile.rebind(cap.row.action, cap.row.slot, control);
    if (result.ok) {
      input.applyProfile(performance.now());
      const store = getCore(this).services.get(SETTINGS_SERVICE);
      void store.save({ ...store.current, input: { bindingsDelta: Object.fromEntries(Object.entries(input.profile.delta).map(([k, v]) => [k, [...v]])) } }).catch(() => undefined);
      this.status?.setText('');
    } else if (result.reason === 'duplicate') {
      this.status?.setText(t('controls.duplicate'));
    } else {
      this.status?.setText(tx('controls.conflict', { key: controlLabel(control), action: other ? tx(`controls.${other}`) : '?' }));
    }
    cap.text.setText(this.keyOf(cap.row));
    this.capturing = null;
  }

  private resetAll(): void {
    const input = getCore(this).services.get(INPUT_SERVICE);
    input.profile.resetAll();
    input.applyProfile(performance.now());
    const store = getCore(this).services.get(SETTINGS_SERVICE);
    void store.save({ ...store.current, input: { bindingsDelta: {} } }).catch(() => undefined);
    for (const [row, text] of this.texts) text.setText(this.keyOf(row));
    this.status?.setText(t('controls.reset.done'));
    this.capturing = null;
  }
}
