/** Lectura de un mando en un instante (lo que da `navigator.getGamepads()` en el mapeo estándar). */
export interface PadSnapshot {
  /** Botones del mapeo estándar: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 10 L3, 11 R3, 12–15 cruceta. */
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  /** Ejes: 0–1 stick izquierdo (X, Y), 2–3 derecho. */
  readonly axes: readonly number[];
}

export interface PadChange {
  /** `Pad:A`, `Pad:DpadUp`, `Pad:LeftStickLeft`… */
  readonly control: string;
  readonly value: 0 | 1;
}

/** Nombres de los botones del mapeo estándar, por índice (`Pad:<nombre>`). */
export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'DpadUp', 'DpadDown', 'DpadLeft', 'DpadRight'] as const;
const BUTTONS = PAD_BUTTONS;
/** Direcciones que se repiten al mantenerlas (mover el cursor o recorrer menús). */
const REPEATING = new Set(['DpadUp', 'DpadDown', 'DpadLeft', 'DpadRight', 'LeftStickUp', 'LeftStickDown', 'LeftStickLeft', 'LeftStickRight', 'RightStickUp', 'RightStickDown']);

export interface PadOptions {
  /** Zona muerta del stick: por debajo no cuenta (filtra el ruido y el desvío). */
  readonly deadzone?: number;
  /** Segundos hasta la primera repetición y entre repeticiones. */
  readonly repeatDelay?: number;
  readonly repeatEvery?: number;
}

/**
 * Convierte lecturas de un mando en pulsaciones y soltados de controles (`Pad:*`). Puro: sin DOM ni reloj propio (recibe el tiempo).
 * El stick izquierdo se vuelve cuatro direcciones digitales; las direcciones y los gatillos pasan a «pulsado» con la zona muerta, y las
 * direcciones se repiten mientras se mantienen (cursor de casillas).
 */
export class GamepadTracker {
  private readonly down = new Set<string>();
  private readonly nextRepeat = new Map<string, number>();
  private readonly deadzone: number;
  private readonly repeatDelay: number;
  private readonly repeatEvery: number;

  constructor(opts: PadOptions = {}) {
    this.deadzone = opts.deadzone ?? 0.5;
    this.repeatDelay = opts.repeatDelay ?? 0.4;
    this.repeatEvery = opts.repeatEvery ?? 0.13;
  }

  /** Cambios desde la última lectura. `now` en segundos. */
  update(pad: PadSnapshot, now: number): PadChange[] {
    const state = this.read(pad);
    const out: PadChange[] = [];
    for (const name of state) {
      if (!this.down.has(name)) {
        this.down.add(name);
        out.push({ control: `Pad:${name}`, value: 1 });
        if (REPEATING.has(name)) this.nextRepeat.set(name, now + this.repeatDelay);
      } else {
        const due = this.nextRepeat.get(name);
        if (due !== undefined && now >= due) {
          out.push({ control: `Pad:${name}`, value: 0 }, { control: `Pad:${name}`, value: 1 });
          this.nextRepeat.set(name, now + this.repeatEvery);
        }
      }
    }
    for (const name of [...this.down]) {
      if (state.has(name)) continue;
      this.down.delete(name);
      this.nextRepeat.delete(name);
      out.push({ control: `Pad:${name}`, value: 0 });
    }
    return out;
  }

  /** Suelta todo (el mando se desconectó o se perdió el foco). */
  releaseAll(): PadChange[] {
    const out = [...this.down].map((name): PadChange => ({ control: `Pad:${name}`, value: 0 }));
    this.down.clear();
    this.nextRepeat.clear();
    return out;
  }

  private read(pad: PadSnapshot): Set<string> {
    const on = new Set<string>();
    pad.buttons.forEach((b, i) => {
      const name = BUTTONS[i];
      if (name && (b.pressed || b.value > this.deadzone)) on.add(name);
    });
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    // Con el stick en diagonal manda el eje más inclinado (una sola dirección a la vez).
    if (Math.abs(x) > this.deadzone || Math.abs(y) > this.deadzone) {
      if (Math.abs(x) >= Math.abs(y)) on.add(x < 0 ? 'LeftStickLeft' : 'LeftStickRight');
      else on.add(y < 0 ? 'LeftStickUp' : 'LeftStickDown');
    }
    // Stick derecho: lo mismo, con su propia zona muerta (zoom con arriba/abajo, poderes 5 y 6 con izquierda/derecha).
    const rx = pad.axes[2] ?? 0;
    const ry = pad.axes[3] ?? 0;
    if (Math.abs(rx) > this.deadzone || Math.abs(ry) > this.deadzone) {
      if (Math.abs(rx) >= Math.abs(ry)) on.add(rx < 0 ? 'RightStickLeft' : 'RightStickRight');
      else on.add(ry < 0 ? 'RightStickUp' : 'RightStickDown');
    }
    return on;
  }
}
