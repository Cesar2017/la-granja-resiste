import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent, validateContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { TutorialFlow } from '../../../src/game/tutorial/TutorialFlow';

const content = loadContent(rawContent);
const def = content.get(CONTENT.tutorial);
const id = (flow: TutorialFlow): string | undefined => flow.step?.id;

describe('TutorialFlow', () => {
  it('avanza al colocar cada objeto pedido, en orden', () => {
    const f = new TutorialFlow(def.steps);
    expect(id(f)).toBe('molino');
    f.placedDefense('gallina'); // fuera de orden: se recuerda
    expect(id(f)).toBe('molino');
    f.placedDefense('molino_viento');
    expect(id(f)).toBe('tiza'); // la gallina ya estaba puesta: se salta
    f.placedDefense('linea_tiza');
    expect(id(f)).toBe('migas');
  });

  it('los pasos de tiempo terminan solos y al final la guía acaba', () => {
    const f = new TutorialFlow(def.steps);
    for (const d of ['molino_viento', 'gallina', 'linea_tiza']) f.placedDefense(d);
    f.tick(7.9);
    expect(id(f)).toBe('migas');
    f.tick(0.2);
    expect(id(f)).toBe('final');
    f.tick(7);
    expect(f.done).toBe(true);
    expect(f.step).toBeNull();
  });

  it('saltar la termina al instante', () => {
    const f = new TutorialFlow(def.steps);
    f.skip();
    expect(f.done).toBe(true);
  });

  it('informa de la posición «n de total»', () => {
    const f = new TutorialFlow(def.steps);
    expect(f.position).toEqual({ n: 1, total: def.steps.length });
  });
});

describe('tutorial.json', () => {
  it('apunta a un nivel y a objetos que existen y están en ese nivel', () => {
    expect(validateContent(rawContent).ok).toBe(true);
    const bad = validateContent({ ...rawContent, tutorial: { ...def, steps: [{ id: 'x', text: 'tutorial.molino', until: { type: 'placed', defId: 'no_existe' } }] } });
    expect(bad.ok).toBe(false);
    const wrongLevel = validateContent({ ...rawContent, tutorial: { ...def, levelId: 'no_hay' } });
    expect(wrongLevel.ok).toBe(false);
  });
});
