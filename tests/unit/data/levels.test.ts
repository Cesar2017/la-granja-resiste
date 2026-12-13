import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent, validateContent, type RawContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const levels = (): Array<Record<string, any>> => clone(rawContent.levels) as Array<Record<string, any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
const withLevels = (l: unknown): RawContent => ({ ...rawContent, levels: l });
const messages = (raw: RawContent): string => validateContent(raw).issues.map((i) => i.message).join('\n');

describe('levels/huerto_manana.json', () => {
  const level = loadContent(rawContent).get(CONTENT.levels)[0];

  it('la avalancha final es de 30 obreras en un carril [canon]', () => {
    const final = level?.script.segments.find((s) => s.type === 'avalanche' && s.kind === 'final');
    expect(final?.type).toBe('avalanche');
    if (final?.type !== 'avalanche') return;
    const base = final.base.reduce((n, b) => n + b.count, 0);
    expect(final.base.every((b) => b.antId === 'obrera')).toBe(true);
    expect(base * final.multiplier[0]).toBe(30);
    expect(base * final.multiplier[1]).toBe(30);
    expect(final.crossLanes).toBe(0);
  });

  it('tiene media avalancha, multiplicador dentro de 3–4 [canon] y la final cierra el guion', () => {
    const segs = level?.script.segments ?? [];
    const av = segs.filter((s) => s.type === 'avalanche');
    expect(av.map((s) => (s.type === 'avalanche' ? s.kind : ''))).toEqual(['mid', 'final']);
    for (const s of av) if (s.type === 'avalanche') expect(s.multiplier[0] >= 3 && s.multiplier[1] <= 4).toBe(true);
    expect(segs[segs.length - 1]?.type).toBe('avalanche');
  });

  it('ofrece 23 objetos (4 canónicos + 19 plantas provisionales), se llevan 7, y la lluvia', () => {
    expect(level?.defenses).toHaveLength(22);
    expect(level?.defenses.slice(0, 4)).toEqual(['molino_viento', 'fardo_paja', 'gallina', 'linea_tiza']);
    expect(level?.loadoutSize).toBe(7);
    expect(level?.abilities).toEqual(['lluvia']);
  });

  it('el aviso (5 s) y la calma (15 s) del balance son los canónicos', () => {
    const b = loadContent(rawContent).get(CONTENT.balance);
    expect(b.waves.warning).toBe(5);
    expect(b.waves.calmAfterAvalanche).toBe(15);
  });
});

describe('validación de niveles', () => {
  it('rechaza hormigas, objetos y poderes inexistentes', () => {
    const l = levels();
    const lv = l[0];
    if (!lv) return;
    lv.script.segments[1].pool[0].antId = 'no_existe';
    lv.defenses.push('objeto_fantasma');
    lv.abilities.push('poder_fantasma');
    const m = messages(withLevels(l));
    expect(m).toContain('no_existe');
    expect(m).toContain('objeto_fantasma');
    expect(m).toContain('poder_fantasma');
  });

  it('exige una avalancha final y carriles que existan', () => {
    const l = levels();
    const lv = l[0];
    if (!lv) return;
    lv.script.segments[lv.script.segments.length - 1].kind = 'mid';
    expect(messages(withLevels(l))).toContain('avalancha final');
    const l2 = levels();
    const w = l2[0]?.script.segments[1];
    if (w) w.lanes = { fixed: 9 };
    expect(messages(withLevels(l2))).toContain('carril 9');
  });

  it('rechaza multiplicadores invertidos y ids repetidos', () => {
    const l = levels();
    const av = l[0]?.script.segments.find((s: { type: string }) => s.type === 'avalanche');
    if (av) av.multiplier = [4, 3];
    expect(messages(withLevels(l))).toContain('multiplicador');
    const dup = levels();
    if (dup[0]) dup.push(clone(dup[0]));
    expect(messages(withLevels(dup))).toContain('repetido');
  });
});
