import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent, validateContent, type RawContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { CANON_COOLDOWNS } from '../../../src/game/content/schemas/abilities';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const list = (): Array<Record<string, unknown>> => clone(rawContent.abilities) as Array<Record<string, unknown>>;
const withAbilities = (abilities: unknown): RawContent => ({ ...rawContent, abilities });
const messages = (raw: RawContent): string => validateContent(raw).issues.map((i) => i.message).join('\n');

describe('abilities.json', () => {
  it('trae los 6 poderes con la espera canónica', () => {
    const defs = loadContent(rawContent).get(CONTENT.abilities);
    expect(defs.map((d) => d.id).sort()).toEqual(Object.keys(CANON_COOLDOWNS).sort());
    for (const d of defs) expect(d.cooldown, d.id).toBe(CANON_COOLDOWNS[d.id]);
  });

  it('una espera distinta del canon falla, salvo con canonOverride', () => {
    const l = list();
    const first = l[0];
    if (first) first.cooldown = 10;
    expect(messages(withAbilities(l))).toContain('canon');
    if (first) first.canonOverride = 'ADR-040';
    expect(validateContent(withAbilities(l)).ok).toBe(true);
  });

  it('rechaza estados inexistentes, targeting incoherente y parámetros que faltan', () => {
    const a = list();
    const lluvia = a.find((x) => x.id === 'lluvia');
    if (lluvia) lluvia.params = { status: 'no_existe', duration: 8 };
    expect(messages(withAbilities(a))).toContain('no_existe');

    const b = list();
    const perro = b.find((x) => x.id === 'perro_pastor');
    if (perro) perro.targeting = 'none';
    expect(messages(withAbilities(b))).toContain('targeting');

    const c = list();
    const cosecha = c.find((x) => x.id === 'cosecha');
    if (cosecha) cosecha.params = {};
    expect(messages(withAbilities(c))).toContain('params.multiplier');
  });

  it('el balance trae los granos iniciales', () => {
    expect(loadContent(rawContent).get(CONTENT.balance).economy.startGrains).toBeGreaterThan(0);
  });
});
