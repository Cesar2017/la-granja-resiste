import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent, validateContent, type RawContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const withAnts = (ants: unknown): RawContent => ({ ...rawContent, ants });
const antList = (): Array<Record<string, unknown>> => clone(rawContent.ants) as Array<Record<string, unknown>>;
const messages = (raw: RawContent): string => validateContent(raw).issues.map((i) => i.message).join('\n');

describe('ants.json', () => {
  it('define la obrera con feromona y comportamiento registrado', () => {
    const a = loadContent(rawContent).getById(CONTENT.ants, 'obrera');
    expect(a.navigation).toBe('pheromone');
    expect(a.leavesTrail).toBe(true);
    expect(a.behavior).toBe('obrera');
    expect(a.speed).toBeGreaterThan(0);
  });

  it('rechaza ids duplicados', () => {
    const list = antList();
    const first = list[0];
    if (first) list.push({ ...first });
    const r = validateContent(withAnts(list));
    expect(r.ok).toBe(false);
  });

  it('rechaza un comportamiento no registrado', () => {
    const list = antList();
    const first = list[0];
    if (first) first.behavior = 'inexistente';
    expect(validateContent(withAnts(list)).ok).toBe(false);
  });

  it('rechaza un personaje visual que no está en animations.json', () => {
    const list = antList();
    const first = list[0];
    if (first) first.visual = { ...(first.visual as object), character: 'no_existe' };
    expect(validateContent(withAnts(list)).ok).toBe(false);
  });

  it('rechaza campos desconocidos y velocidades no positivas', () => {
    const extra = antList();
    const e0 = extra[0];
    if (e0) e0.sorpresa = 1;
    expect(validateContent(withAnts(extra)).ok).toBe(false);
    const slow = antList();
    const s0 = slow[0];
    if (s0) s0.speed = 0;
    expect(validateContent(withAnts(slow)).ok).toBe(false);
    expect(messages(withAnts(slow)).length).toBeGreaterThan(0);
  });
});
