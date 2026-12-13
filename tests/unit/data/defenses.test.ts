import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent, validateContent, type RawContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { CANON_COSTS } from '../../../src/game/content/schemas/defenses';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const withDefenses = (defenses: unknown): RawContent => ({ ...rawContent, defenses });
const list = (): Array<Record<string, unknown>> => clone(rawContent.defenses) as Array<Record<string, unknown>>;
const messages = (raw: RawContent): string => validateContent(raw).issues.map((i) => i.message).join('\n');

describe('defenses.json', () => {
  it('trae los 12 objetos de la hoja de diseño con el coste canónico', () => {
    const defs = loadContent(rawContent).get(CONTENT.defenses).filter((d) => !d.tags.includes('cultivo'));
    expect(defs.map((d) => d.id).sort()).toEqual(Object.keys(CANON_COSTS).sort());
    for (const d of defs) expect(d.cost, d.id).toBe(CANON_COSTS[d.id]);
  });

  it('los muros tienen vida y la tiza no bloquea ni recibe daño', () => {
    const defs = loadContent(rawContent).get(CONTENT.defenses);
    const tiza = defs.find((d) => d.id === 'linea_tiza');
    expect(tiza?.health).toBeUndefined();
    expect(tiza?.blocks).toBe(false);
    for (const d of defs.filter((x) => x.blocks)) expect(d.health, d.id).toBeGreaterThan(0);
  });

  it('un coste distinto del canon falla, salvo con canonOverride', () => {
    const l = list();
    const first = l[0];
    if (first) first.cost = 60;
    expect(validateContent(withDefenses(l)).ok).toBe(false);
    expect(messages(withDefenses(l))).toContain('canon');
    if (first) first.canonOverride = 'ADR-030';
    expect(validateContent(withDefenses(l)).ok).toBe(true);
  });

  it('rechaza ids duplicados, comportamientos sin registrar y personajes inexistentes', () => {
    const dup = list();
    const d0 = dup[0];
    if (d0) dup.push({ ...d0 });
    expect(validateContent(withDefenses(dup)).ok).toBe(false);

    const behavior = list();
    const b0 = behavior[0];
    if (b0) b0.behavior = 'comportamiento_inexistente';
    expect(validateContent(withDefenses(behavior)).ok).toBe(false);

    const visual = list();
    const v0 = visual[0];
    if (v0) v0.visual = { character: 'obj_no_existe', icon: 'x' };
    expect(messages(withDefenses(visual))).toContain('obj_no_existe');
  });

  it('bloquear exige vida y el productor exige every y amount', () => {
    const noHealth = list();
    const n1 = noHealth[1];
    if (n1) delete n1.health;
    expect(messages(withDefenses(noHealth))).toContain('health');

    const noParams = list();
    const p0 = noParams[0];
    if (p0) p0.params = {};
    expect(messages(withDefenses(noParams))).toContain('every');
  });

  it('rechaza campos desconocidos', () => {
    const l = list();
    const first = l[0];
    if (first) first.sorpresa = 1;
    expect(validateContent(withDefenses(l)).ok).toBe(false);
  });
});
