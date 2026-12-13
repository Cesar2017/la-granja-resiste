import { GameError } from '../core/errors';
import type { InputContextStack } from './InputContextStack';
import type { ActionDef, ActionEvent, ActionMapping, ActionPhase, DeviceKind, RawInput, Vec2 } from './types';

export interface Binding {
  readonly action: string;
  readonly control: string;
  /** Ordenados alfabéticamente: Alt, Ctrl, Shift. */
  readonly modifiers: readonly string[];
}

const MODIFIER_OF: Readonly<Record<string, string>> = {
  'Key:ShiftLeft': 'Shift',
  'Key:ShiftRight': 'Shift',
  'Key:ControlLeft': 'Ctrl',
  'Key:ControlRight': 'Ctrl',
  'Key:AltLeft': 'Alt',
  'Key:AltRight': 'Alt',
};

/** `"Shift+Mouse:Left"` → control `Mouse:Left` con modificador `Shift`. */
export function parseBinding(action: string, text: string): Binding {
  const parts = text.split('+');
  const control = parts.pop();
  if (!control || !control.includes(':')) throw new GameError('input/bad_binding', `Binding inválido: "${text}"`, { action });
  return { action, control, modifiers: parts.sort() };
}

interface Held {
  readonly action: string;
  readonly context: string;
  readonly startTime: number;
  readonly source: ActionEvent['source'];
  readonly pointer: Vec2 | undefined;
  readonly pointerId: number | undefined;
  readonly blockedByUi: boolean;
}

/**
 * RawInput + asignaciones + contexto activo → ActionEvent.
 * Mantiene qué controles están pulsados para generar started / held / ended y para cancelarlos al apilar un contexto modal.
 */
export class ActionMapper {
  private readonly byControl = new Map<string, Binding[]>();
  private readonly down = new Map<string, Held>();
  private readonly mods = new Set<string>();
  private readonly suppressed = new Set<string>();
  private fresh = new Set<string>();

  private readonly known: ReadonlySet<string>;

  constructor(
    actions: readonly ActionDef[],
    mapping: ActionMapping,
    private readonly stack: InputContextStack,
  ) {
    this.known = new Set(actions.map((a) => a.id));
    this.index(mapping);
  }

  /** Cambia las asignaciones en vivo (reasignación). Cancela lo que estuviera pulsado para no dejar nada colgado. */
  setMapping(mapping: ActionMapping, now: number): ActionEvent[] {
    const canceled = this.cancelAll(now);
    this.byControl.clear();
    this.index(mapping);
    return canceled;
  }

  private index(mapping: ActionMapping): void {
    for (const [action, controls] of Object.entries(mapping)) {
      if (!this.known.has(action)) throw new GameError('input/unknown_action', `Acción sin definir en el mapeo: ${action}`);
      for (const text of controls) {
        const b = parseBinding(action, text);
        const list = this.byControl.get(b.control) ?? [];
        list.push(b);
        this.byControl.set(b.control, list);
      }
    }
  }

  map(batch: readonly RawInput[]): ActionEvent[] {
    this.fresh = new Set();
    const out: ActionEvent[] = [];
    for (const raw of batch) {
      const mod = MODIFIER_OF[raw.control];
      if (mod) {
        if (raw.value > 0) this.mods.add(mod);
        else this.mods.delete(mod);
      }

      const key = downKey(raw);
      if (this.suppressed.has(key)) {
        // Control que estaba pulsado cuando se apiló un contexto modal: se ignora hasta que se suelte.
        if (raw.value <= 0) this.suppressed.delete(key);
        continue;
      }

      const held = this.down.get(key);
      if (raw.value > 0) {
        if (held) continue; // repetición del SO: la repetición la decide el perfil
        const binding = this.pick(raw.control);
        if (!binding) continue;
        const route = this.stack.route(binding.action);
        if (!route) continue;
        const entry: Held = {
          action: route.action,
          context: route.context,
          startTime: raw.time,
          source: { device: raw.device, deviceId: raw.deviceId, control: raw.control },
          pointer: raw.pos,
          pointerId: raw.pointerId,
          blockedByUi: raw.uiCaptured === true,
        };
        this.down.set(key, entry);
        this.fresh.add(key);
        out.push(this.event(entry, 'started', raw.time, raw.pos));
      } else if (held) {
        this.down.delete(key);
        out.push(this.event(held, 'ended', raw.time, raw.pos));
      }
    }
    return out;
  }

  /** Eventos `held` de lo que sigue pulsado (excepto lo que acaba de empezar en este lote). Uno por llamada. */
  heldEvents(now: number): ActionEvent[] {
    const out: ActionEvent[] = [];
    for (const [key, entry] of this.down) {
      if (!this.fresh.has(key)) out.push(this.event(entry, 'held', now, entry.pointer));
    }
    return out;
  }

  /** Cancela todo lo pulsado (contexto modal apilado, pérdida de foco). Los controles quedan ignorados hasta soltarse. */
  cancelAll(now: number): ActionEvent[] {
    const out: ActionEvent[] = [];
    for (const [key, entry] of this.down) {
      out.push(this.event(entry, 'canceled', now, entry.pointer));
      this.suppressed.add(key);
    }
    this.down.clear();
    return out;
  }

  /** Foco perdido: además de cancelar, olvida los modificadores. */
  reset(now: number): ActionEvent[] {
    const out = this.cancelAll(now);
    this.mods.clear();
    this.suppressed.clear();
    return out;
  }

  private pick(control: string): Binding | undefined {
    const candidates = this.byControl.get(control);
    if (!candidates) return undefined;
    let best: Binding | undefined;
    for (const c of candidates) {
      if (!c.modifiers.every((m) => this.mods.has(m))) continue;
      if (!best || c.modifiers.length > best.modifiers.length) best = c; // gana el más específico
    }
    return best;
  }

  private event(e: Held, phase: ActionPhase, time: number, pos: Vec2 | undefined): ActionEvent {
    const pointer = pos ?? e.pointer;
    return {
      action: e.action,
      phase,
      value: phase === 'ended' || phase === 'canceled' ? 0 : 1,
      ...(pointer ? { pointer } : {}),
      source: e.source,
      context: e.context,
      heldTime: Math.max(0, (time - e.startTime) / 1000),
      time,
      ...(e.pointerId !== undefined ? { pointerId: e.pointerId } : {}),
      blockedByUi: e.blockedByUi,
    };
  }
}

function downKey(raw: { device: DeviceKind; deviceId: string; control: string; pointerId?: number }): string {
  return `${raw.device}:${raw.deviceId}:${raw.control}:${raw.pointerId ?? ''}`;
}
