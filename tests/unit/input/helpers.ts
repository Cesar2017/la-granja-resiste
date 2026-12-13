import { createInputSystem, type ActionDef, type ActionEvent, type ContextDef, type RawInput } from '../../../src/engine/input';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';

/** Sistema de entrada con los datos reales del repositorio y un adaptador virtual para inyectar RawInput. */
export function realInput() {
  const content = loadContent(rawContent);
  const actions = content.get(CONTENT.inputActions) as readonly ActionDef[];
  const contexts = content.get(CONTENT.inputContexts) as readonly ContextDef[];
  const mapping = content.get(CONTENT.inputMapping);
  const sys = createInputSystem(actions, contexts, mapping);

  const events: ActionEvent[] = [];
  // El colector declina (false) para no consumir: así los manejadores que registre cada prueba también se ejecutan.
  for (const c of contexts) for (const a of actions) sys.dispatcher.on(c.id, a.id, (e) => { events.push(e); return false; });

  let sink: ((r: RawInput) => void) | null = null;
  sys.manager.attach({ kind: 'virtual', connect: (s) => { sink = s; }, disconnect: () => { sink = null; } });

  let now = 1000;
  return {
    ...sys,
    events,
    actions,
    contexts,
    mapping,
    /** Encola entradas (llegan entre frames). */
    send: (...inputs: RawInput[]): void => { for (const i of inputs) sink?.({ ...i, time: i.time || now }); },
    /** Reparte un frame de `ms` ms. Devuelve las acciones entregadas en él. */
    pump: (ms = 16): ActionEvent[] => {
      const before = events.length;
      now += ms;
      sys.manager.pump(now);
      return events.slice(before);
    },
    get now(): number { return now; },
  };
}

export const label = (e: ActionEvent): string => `${e.context}/${e.action}:${e.phase}`;

export const key = (code: string, value: 0 | 1): RawInput => ({ device: 'keyboard', deviceId: 'kbd', control: `Key:${code}`, value, time: 0 });

export const mouse = (button: 'Left' | 'Right', value: 0 | 1, x: number, y: number, extra: Partial<RawInput> = {}): RawInput => ({
  device: 'mouse', deviceId: 'pointer1', control: `Mouse:${button}`, value, pos: { x, y }, pointerId: 1, time: 0, ...extra,
});
