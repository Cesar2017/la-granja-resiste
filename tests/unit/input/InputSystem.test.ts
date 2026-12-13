import { describe, expect, it } from 'vitest';
import { ActionMapper, InputContextStack, parseBinding, type ActionDef, type ContextDef } from '../../../src/engine/input';
import { key, label, mouse, realInput } from './helpers';

describe('parseBinding', () => {
  it('separa modificadores del control', () => {
    expect(parseBinding('SELECT', 'Mouse:Left')).toEqual({ action: 'SELECT', control: 'Mouse:Left', modifiers: [] });
    expect(parseBinding('PLACE', 'Shift+Mouse:Left')).toEqual({ action: 'PLACE', control: 'Mouse:Left', modifiers: ['Shift'] });
    expect(parseBinding('X', 'Shift+Ctrl+Key:KeyA').modifiers).toEqual(['Ctrl', 'Shift']);
  });

  it('rechaza bindings sin control', () => {
    expect(() => parseBinding('X', 'Shift+')).toThrow();
    expect(() => parseBinding('X', 'nada')).toThrow();
  });
});

describe('mapeo y contextos (datos reales)', () => {
  it('clic izquierdo en Gameplay → SELECT started/ended con la posición', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(mouse('Left', 1, 300, 400));
    const down = s.pump();
    expect(down.map(label)).toEqual(['Gameplay/SELECT:started']);
    expect(down[0]?.pointer).toEqual({ x: 300, y: 400 });
    s.send(mouse('Left', 0, 300, 400));
    expect(s.pump().map(label)).toContain('Gameplay/SELECT:ended');
  });

  it('P y Esc en Gameplay → PAUSE y CANCEL', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1), key('Escape', 1));
    expect(s.pump().map(label)).toEqual(['Gameplay/PAUSE:started', 'Gameplay/CANCEL:started']);
  });

  it('en MainMenu solo Enter (CONFIRM) y Esc (CANCEL, para volver atrás); el clic se descarta', () => {
    const s = realInput();
    s.stack.reset(['MainMenu']);
    s.send(mouse('Left', 1, 10, 10), key('Escape', 1), key('Enter', 1));
    expect(s.pump().map(label)).toEqual(['MainMenu/CANCEL:started', 'MainMenu/CONFIRM:started']);
  });

  it('con Pause apilada, el clic no llega al tablero y Esc/P llegan a Pause', () => {
    const s = realInput();
    s.stack.reset(['Gameplay', 'Pause']);
    s.send(mouse('Left', 1, 500, 300));
    expect(s.pump()).toEqual([]);
    s.send(key('Escape', 1));
    expect(s.pump().map(label)).toEqual(['Pause/CANCEL:started']);
  });

  it('una tecla sin asignar no genera nada', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyZ', 1));
    expect(s.pump()).toEqual([]);
  });

  it('la repetición del SO (down sin up) no repite started', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1));
    s.pump();
    s.send(key('KeyP', 1), key('KeyP', 1));
    expect(s.pump().map(label)).toEqual(['Gameplay/PAUSE:held']);
  });

  it('held: una vez por frame mientras sigue pulsado, con heldTime creciente; no en el frame de started', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1));
    expect(s.pump().map((e) => e.phase)).toEqual(['started']);
    const h1 = s.pump(500);
    const h2 = s.pump(500);
    expect(h1.map((e) => e.phase)).toEqual(['held']);
    expect(h2[0]?.heldTime).toBeGreaterThan(h1[0]?.heldTime ?? 0);
    s.send(key('KeyP', 0));
    expect(s.pump().map((e) => e.phase)).toEqual(['ended']);
    expect(s.pump()).toEqual([]);
  });

  it('el `ended` va al mismo contexto que el `started` aunque la pila cambie entre medias', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(mouse('Left', 1, 1, 1));
    s.pump();
    s.stack.reset(['MainMenu']); // sin push modal: no cancela
    s.send(mouse('Left', 0, 1, 1));
    expect(s.pump().map(label)).toEqual(['Gameplay/SELECT:ended']);
  });
});

describe('teclas pegadas y foco', () => {
  it('apilar un contexto modal cancela lo que estaba mantenido y ignora su `up`', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1));
    s.pump();
    s.stack.push('Pause'); // modal
    const canceled = s.events.filter((e) => e.phase === 'canceled');
    expect(canceled.map(label)).toEqual(['Gameplay/PAUSE:canceled']);
    s.send(key('KeyP', 0)); // soltar la tecla no genera `ended` ni acciones fantasma
    expect(s.pump()).toEqual([]);
    // y después se puede volver a pulsar con normalidad en el contexto Pause
    s.send(key('KeyP', 1));
    expect(s.pump().map(label)).toEqual(['Pause/PAUSE:started']);
  });

  it('apilar un contexto NO modal no cancela nada', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1));
    s.pump();
    s.stack.push('Gameplay'); // idempotente
    expect(s.events.some((e) => e.phase === 'canceled')).toBe(false);
  });

  it('cancelAll (blur) cancela todo lo pulsado y limpia el estado', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1), mouse('Left', 1, 5, 5));
    s.pump();
    s.manager.cancelAll();
    expect(s.events.filter((e) => e.phase === 'canceled').map(label).sort()).toEqual(['Gameplay/PAUSE:canceled', 'Gameplay/SELECT:canceled']);
    s.send(key('KeyP', 0), mouse('Left', 0, 5, 5));
    expect(s.pump()).toEqual([]);
    s.send(key('KeyP', 1));
    expect(s.pump().map(label)).toEqual(['Gameplay/PAUSE:started']);
  });

  it('tras cancelAll una tecla cuyo `up` se perdió no queda pegada: la nueva pulsación funciona', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1));
    s.pump();
    s.manager.cancelAll(); // la ventana perdió el foco y el keyup nunca llegó
    s.send(key('KeyP', 1)); // vuelve y pulsa de nuevo, sin up intermedio
    expect(s.pump().map(label)).toEqual(['Gameplay/PAUSE:started']);
  });

  it('cancelAll descarta la entrada que estaba en cola', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(key('KeyP', 1));
    s.manager.cancelAll();
    expect(s.pump()).toEqual([]);
  });
});

describe('sin duplicados y UI', () => {
  it('un clic que empezó sobre la UI no llega al tablero (started, held ni ended)', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(mouse('Left', 1, 1200, 35, { uiCaptured: true }));
    expect(s.pump()).toEqual([]);
    expect(s.pump()).toEqual([]);
    s.send(mouse('Left', 0, 1200, 35, { uiCaptured: true }));
    expect(s.pump()).toEqual([]);
  });

  it('un clic fuera de la UI sí llega', () => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    s.send(mouse('Left', 1, 400, 400, { uiCaptured: false }));
    expect(s.pump().map(label)).toEqual(['Gameplay/SELECT:started']);
  });

  it('dos controles asignados a la misma acción en el mismo frame → una sola entrega', () => {
    const actions: ActionDef[] = [{ id: 'CONFIRM', kind: 'button', repeatable: false, description: 'x' }];
    const contexts: ContextDef[] = [{ id: 'Menu', modal: true, accepts: ['CONFIRM'], passthrough: [], reinterpret: {} }];
    const s = realInput();
    const stack = new InputContextStack(contexts);
    stack.push('Menu');
    const mapper = new ActionMapper(actions, { CONFIRM: ['Key:Enter', 'Key:NumpadEnter'] }, stack);
    const raw = [key('Enter', 1), key('NumpadEnter', 1)];
    const resolved = s.resolver.resolve(mapper.map(raw));
    expect(resolved).toHaveLength(1);
  });

  it('el mapper rechaza acciones sin definir', () => {
    const stack = new InputContextStack([]);
    expect(() => new ActionMapper([], { FANTASMA: ['Key:KeyA'] }, stack)).toThrow();
  });
});

describe('modificadores y dispositivo', () => {
  const actions: ActionDef[] = [
    { id: 'SELECT', kind: 'pointer', repeatable: false, description: 'x' },
    { id: 'PLACE_MANY', kind: 'pointer', repeatable: false, description: 'x' },
  ];
  const contexts: ContextDef[] = [{ id: 'G', modal: false, accepts: ['SELECT', 'PLACE_MANY'], passthrough: [], reinterpret: {} }];
  const make = () => {
    const stack = new InputContextStack(contexts);
    stack.push('G');
    return new ActionMapper(actions, { SELECT: ['Mouse:Left'], PLACE_MANY: ['Shift+Mouse:Left'] }, stack);
  };

  it('Shift+clic elige el binding más específico', () => {
    const m = make();
    expect(m.map([mouse('Left', 1, 0, 0)]).map((e) => e.action)).toEqual(['SELECT']);
    const m2 = make();
    expect(m2.map([key('ShiftLeft', 1), mouse('Left', 1, 0, 0)]).map((e) => e.action)).toEqual(['PLACE_MANY']);
  });

  it('soltar Shift vuelve al binding simple', () => {
    const m = make();
    m.map([key('ShiftLeft', 1), key('ShiftLeft', 0)]);
    expect(m.map([mouse('Left', 1, 0, 0)]).map((e) => e.action)).toEqual(['SELECT']);
  });

  it('el dispositivo activo cambia con la última entrada y avisa', () => {
    const s = realInput();
    const seen: string[] = [];
    s.manager.onDeviceChanged((d) => seen.push(d));
    s.send(key('KeyZ', 1));
    s.pump();
    s.send({ ...mouse('Left', 1, 1, 1), device: 'mouse' });
    s.pump();
    expect(seen).toEqual(['keyboard', 'mouse']);
    expect(s.manager.activeDevice).toBe('mouse');
  });
});

describe('independencia de los FPS', () => {
  /** La misma grabación bombeada a distintos ritmos produce las mismas acciones, en el mismo orden. */
  const record = [
    { t: 100, raw: key('KeyP', 1) },
    { t: 300, raw: key('KeyP', 0) },
    { t: 500, raw: mouse('Left', 1, 600, 400) },
    { t: 520, raw: mouse('Left', 0, 600, 400) },
  ];

  const play = (frameMs: number): string[] => {
    const s = realInput();
    s.stack.reset(['Gameplay']);
    const out: string[] = [];
    let i = 0;
    for (let t = 0; t <= 1000; t += frameMs) {
      while (i < record.length && (record[i]?.t ?? Infinity) <= t) {
        const r = record[i]?.raw;
        if (r) s.send({ ...r, time: s.now });
        i++;
      }
      out.push(...s.pump(frameMs).filter((e) => e.phase !== 'held').map(label));
    }
    return out;
  };

  it('a 30, 60 y 144 FPS salen las mismas acciones', () => {
    const base = play(1000 / 60);
    expect(base).toEqual(['Gameplay/PAUSE:started', 'Gameplay/PAUSE:ended', 'Gameplay/SELECT:started', 'Gameplay/SELECT:ended']);
    expect(play(1000 / 30)).toEqual(base);
    expect(play(1000 / 144)).toEqual(base);
  });
});
