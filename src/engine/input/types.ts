export type DeviceKind = 'keyboard' | 'mouse' | 'touch' | 'gamepad' | 'virtual';
export type ActionKind = 'button' | 'axis1d' | 'axis2d' | 'pointer';
export type ActionPhase = 'started' | 'held' | 'ended' | 'canceled';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** Entrada normalizada por un adaptador. `control` es p. ej. `Key:Escape`, `Mouse:Left`, `Gesture:Tap`. */
export interface RawInput {
  readonly device: DeviceKind;
  readonly deviceId: string;
  readonly control: string;
  /** 1 = pulsado, 0 = soltado (los ejes llegarán con el gamepad, Fase 11). */
  readonly value: number;
  /** Coordenadas del espacio del juego (1280×720), ya convertidas por el adaptador. */
  readonly pos?: Vec2;
  readonly pointerId?: number;
  /** El adaptador marca que este puntero cayó sobre la UI: el tablero no debe reaccionar. */
  readonly uiCaptured?: boolean;
  /** `performance.now()` en ms. */
  readonly time: number;
}

export interface ActionEvent {
  readonly action: string;
  readonly phase: ActionPhase;
  readonly value: number;
  readonly pointer?: Vec2;
  readonly source: { readonly device: DeviceKind; readonly deviceId: string; readonly control: string };
  /** Contexto que consumió la acción. */
  readonly context: string;
  /** Segundos desde `started`. */
  readonly heldTime: number;
  readonly time: number;
  readonly pointerId?: number;
  readonly blockedByUi: boolean;
}

export interface ActionDef {
  readonly id: string;
  readonly kind: ActionKind;
  readonly repeatable: boolean;
  readonly description: string;
}

export interface ContextDef {
  readonly id: string;
  /** Un contexto modal bloquea a los inferiores salvo lo que declare en `passthrough`. */
  readonly modal: boolean;
  readonly accepts: readonly string[];
  readonly passthrough: readonly string[];
  /** Acción aceptada → acción entregada (p. ej. SELECT → PLACE_OBJECT en ObjectPlacement). */
  readonly reinterpret: Readonly<Record<string, string>>;
}

/** acción → controles (`Key:KeyP`, `Shift+Mouse:Left`, `Gesture:Tap`). */
export type ActionMapping = Readonly<Record<string, readonly string[]>>;

export interface IInputAdapter {
  readonly kind: DeviceKind;
  connect(sink: (input: RawInput) => void): void;
  disconnect(): void;
  /** Para lo que se lee por sondeo (gestos con tiempo, ejes del gamepad). */
  poll?(now: number): void;
}
