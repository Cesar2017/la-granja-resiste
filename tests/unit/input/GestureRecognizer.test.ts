import { describe, expect, it } from 'vitest';
import { GestureRecognizer, type GestureEvent, type PointerSample } from '../../../src/engine/input';

function setup() {
  const out: GestureEvent[] = [];
  const g = new GestureRecognizer((e) => out.push(e));
  const s = (id: number, phase: PointerSample['phase'], x: number, y: number, time: number): void => g.feed({ id, phase, x, y, time });
  return { out, g, s, kinds: () => out.map((e) => e.kind) };
}

describe('GestureRecognizer', () => {
  it('tap: toque corto sin movimiento', () => {
    const { s, kinds, out } = setup();
    s(1, 'down', 100, 100, 0);
    s(1, 'up', 102, 101, 120);
    expect(kinds()).toEqual(['tap']);
    expect(out[0]?.x).toBe(102);
  });

  it('un toque más lento que 250 ms no es tap', () => {
    const { s, kinds } = setup();
    s(1, 'down', 0, 0, 0);
    s(1, 'up', 0, 0, 400);
    expect(kinds()).toEqual([]);
  });

  it('un movimiento pequeño (≤ 8 px) sigue siendo tap', () => {
    const { s, kinds } = setup();
    s(1, 'down', 0, 0, 0);
    s(1, 'move', 5, 5, 50); // 7.07 px
    s(1, 'up', 5, 5, 100);
    expect(kinds()).toEqual(['tap']);
  });

  it('un arrastre que supera el umbral anula el tap y emite dragStart/dragEnd', () => {
    const { s, kinds, out } = setup();
    s(1, 'down', 0, 0, 0);
    s(1, 'move', 20, 0, 40);
    s(1, 'up', 60, 0, 100);
    expect(kinds()).toEqual(['dragStart', 'dragEnd']);
    expect(out[0]).toMatchObject({ startX: 0, startY: 0 });
  });

  it('long press a los 450 ms (una vez) y luego no hay tap al soltar', () => {
    const { s, g, kinds } = setup();
    s(1, 'down', 10, 10, 0);
    g.update(300);
    expect(kinds()).toEqual([]);
    g.update(450);
    g.update(900);
    s(1, 'up', 10, 10, 950);
    expect(kinds()).toEqual(['longPress']);
  });

  it('mover tras el long press no inicia arrastre', () => {
    const { s, g, kinds } = setup();
    s(1, 'down', 0, 0, 0);
    g.update(500);
    s(1, 'move', 80, 0, 520);
    s(1, 'up', 80, 0, 540);
    expect(kinds()).toEqual(['longPress']);
  });

  it('cancel descarta el puntero sin emitir nada', () => {
    const { s, g, kinds } = setup();
    s(1, 'down', 0, 0, 0);
    s(1, 'cancel', 0, 0, 10);
    g.update(1000);
    s(1, 'up', 0, 0, 1010);
    expect(kinds()).toEqual([]);
  });

  it('un dedo ya en toque largo y otro que llega después son independientes (no hay pinch)', () => {
    const { s, g, out } = setup();
    s(1, 'down', 0, 0, 0);
    g.update(500);
    s(2, 'down', 500, 500, 510);
    s(2, 'up', 500, 500, 560);
    s(1, 'up', 0, 0, 590);
    expect(out.map((e) => `${e.kind}:${e.id}`)).toEqual(['longPress:1', 'tap:2']);
  });

  it('pinch: dos dedos que se separan emiten pinchStart, pinch (scale>1) y pinchEnd, sin taps', () => {
    const { s, out, kinds } = setup();
    s(1, 'down', 100, 100, 0);
    s(2, 'down', 200, 100, 5);
    s(1, 'move', 50, 100, 20);
    s(2, 'move', 250, 100, 20);
    s(1, 'up', 50, 100, 60);
    s(2, 'up', 250, 100, 70);
    expect(kinds()).toEqual(['pinchStart', 'pinch', 'pinch', 'pinchEnd']);
    const pinches = out.filter((e) => e.kind === 'pinch');
    const total = pinches.reduce((acc, e) => acc * (e.scale ?? 1), 1);
    expect(total).toBeCloseTo(2, 5);
    expect(pinches.reduce((acc, e) => acc + (e.dx ?? 0), 0)).toBeCloseTo(0, 5);
  });

  it('pinch: el punto medio que se desplaza da dx/dy (paneo) y scale 1', () => {
    const { s, out } = setup();
    s(1, 'down', 100, 100, 0);
    s(2, 'down', 200, 100, 0);
    s(1, 'move', 130, 120, 10);
    s(2, 'move', 230, 120, 10);
    const ps = out.filter((e) => e.kind === 'pinch');
    expect(ps.reduce((acc, e) => acc * (e.scale ?? 1), 1)).toBeCloseTo(1, 5);
    expect(ps.reduce((acc, e) => acc + (e.dx ?? 0), 0)).toBeCloseTo(30, 5);
    expect(ps.reduce((acc, e) => acc + (e.dy ?? 0), 0)).toBeCloseTo(20, 5);
  });

  it('un dedo que ya arrastra no forma pinch al llegar el segundo', () => {
    const { s, kinds } = setup();
    s(1, 'down', 0, 0, 0);
    s(1, 'move', 40, 0, 10);
    s(2, 'down', 300, 300, 20);
    s(2, 'up', 300, 300, 50);
    s(1, 'up', 80, 0, 90);
    expect(kinds()).toEqual(['dragStart', 'tap', 'dragEnd']);
  });

  it('un tercer dedo no interfiere con el pinch', () => {
    const { s, kinds } = setup();
    s(1, 'down', 0, 0, 0);
    s(2, 'down', 100, 0, 0);
    s(3, 'down', 500, 500, 5);
    s(3, 'up', 500, 500, 30);
    s(1, 'up', 0, 0, 60);
    expect(kinds()[0]).toBe('pinchStart');
    expect(kinds()).toContain('pinchEnd');
    expect(kinds()).not.toContain('longPress');
  });

  it('cancelAll olvida todos los punteros', () => {
    const { s, g, kinds } = setup();
    s(1, 'down', 0, 0, 0);
    g.cancelAll();
    g.update(1000);
    expect(kinds()).toEqual([]);
  });
});
