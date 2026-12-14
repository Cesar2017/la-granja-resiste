import { describe, expect, it } from 'vitest';
import { ContentValidationError } from '../../../src/engine/data/issues';
import { Grid } from '../../../src/engine/grid/Grid';
import { CONTENT, DEFAULT_TERRAIN_ID, loadContent, validateContent, type RawContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const withTerrain = (terrain: unknown): RawContent => ({ ...rawContent, terrain });
const withBalance = (balance: unknown): RawContent => ({ ...rawContent, balance });
const terrainList = (): Array<Record<string, unknown>> => clone(rawContent.terrain) as Array<Record<string, unknown>>;

describe('datos reales del repositorio', () => {
  it('pasan la validación', () => {
    const r = validateContent(rawContent);
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('balance respeta el canon de la hoja de diseño', () => {
    const b = loadContent(rawContent).get(CONTENT.balance);
    expect(b.sim.tickRate).toBe(60);
    expect(b.economy.crumbValue).toBe(5);
    expect(b.economy.crumbTtl).toBe(8);
  });

  it('el terreno incluye pasto, piedra, charco, barro y surco; el surco solo admite cultivos', () => {
    const reg = loadContent(rawContent);
    const ids = reg.get(CONTENT.terrain).map((t) => t.id);
    expect(ids).toEqual(['pasto', 'piedra', 'charco', 'barro', 'surco']);
    expect(reg.getById(CONTENT.terrain, 'surco').allowedTags).toEqual(['cultivo']);
    expect(reg.getById(CONTENT.terrain, 'piedra').buildable).toBe(false);
  });

  it('el contenido cargado es inmutable', () => {
    const reg = loadContent(rawContent);
    const pasto = reg.getById(CONTENT.terrain, 'pasto');
    expect(() => { (pasto as { id: string }).id = 'x'; }).toThrow();
  });

  it('alimenta un Grid 5×9 directamente', () => {
    const reg = loadContent(rawContent);
    const grid = new Grid(5, 9, reg.get(CONTENT.terrain), DEFAULT_TERRAIN_ID);
    grid.setTerrain({ row: 2, col: 4 }, 'charco');
    expect(grid.terrain({ row: 2, col: 4 }).slow?.magnitude).toBeGreaterThan(0);
  });
});

describe('datos inválidos', () => {
  it('id con tildes o mayúsculas → error con archivo y ruta', () => {
    const t = terrainList();
    t[1] = { ...t[1], id: 'Piedra' };
    const r = validateContent(withTerrain(t));
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ file: 'terrain.json', path: '[1].id' });
  });

  it('ids duplicados', () => {
    const t = terrainList();
    t.push({ ...t[0] });
    const r = validateContent(withTerrain(t));
    expect(r.issues.some((i) => i.message.includes('duplicado'))).toBe(true);
  });

  it('campo desconocido (typo) falla', () => {
    const t = terrainList();
    t[0] = { ...t[0], buildabel: true };
    expect(validateContent(withTerrain(t)).ok).toBe(false);
  });

  it('ratio fuera de [0,1] falla', () => {
    const t = terrainList();
    t[2] = { ...t[2], slow: { magnitude: 1.5, source: 'terrain' } };
    expect(validateContent(withTerrain(t)).ok).toBe(false);
  });

  it('falta el terreno base pasto', () => {
    const t = terrainList().filter((x) => x['id'] !== 'pasto');
    const r = validateContent(withTerrain(t));
    expect(r.issues.some((i) => i.code === 'missing_required')).toBe(true);
  });

  it('wetVariant sin slow es incoherente', () => {
    const t = terrainList();
    t[1] = { ...t[1], wetVariant: { slowMagnitude: 0.5 } };
    expect(validateContent(withTerrain(t)).issues.some((i) => i.code === 'inconsistent')).toBe(true);
  });

  it('balance: tickRate no entero y campo ausente', () => {
    const b = clone(rawContent.balance) as Record<string, Record<string, unknown>>;
    b['sim'] = { tickRate: 59.5, maxTicksPerFrame: 5 };
    delete b['fx'];
    const r = validateContent(withBalance(b));
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.path)).toEqual(expect.arrayContaining(['sim.tickRate', 'fx']));
  });

  it('acumula errores de varios archivos a la vez', () => {
    const r = validateContent({ ...rawContent, terrain: [], balance: 5 });
    expect(new Set(r.issues.map((i) => i.file))).toEqual(new Set(['terrain.json', 'balance.json']));
  });

  it('loadContent lanza ContentValidationError con la lista de errores', () => {
    expect(() => loadContent({ ...rawContent, terrain: 'x', balance: 'y' })).toThrow(ContentValidationError);
    try {
      loadContent({ ...rawContent, terrain: 'x', balance: 'y' });
    } catch (e) {
      expect(e).toBeInstanceOf(ContentValidationError);
      expect((e as ContentValidationError).issues.length).toBeGreaterThan(0);
    }
  });
});

describe('animations.json y assets-manifest.json', () => {
  const anim = (): Record<string, any> => clone(rawContent.animations) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const codes = (raw: RawContent): string[] => {
    const r = validateContent(raw);
    return r.ok ? [] : r.issues.map((i) => `${i.file}:${i.code}`);
  };

  it('un preset desconocido se rechaza', () => {
    const a = anim();
    a.characters.ant_obrera.clips.walk.preset = 'salto_mortal';
    expect(codes({ ...rawContent, animations: a }).some((c) => c.startsWith('animations.json'))).toBe(true);
  });

  it('un stateClips que apunta a un clip inexistente es unknown_ref', () => {
    const a = anim();
    a.stateClips.obrera.stateClips.walking = 'no_existe';
    expect(codes({ ...rawContent, animations: a })).toContain('animations.json:unknown_ref');
  });

  it('un fallback inexistente es unknown_ref', () => {
    const a = anim();
    a.characters.ant_obrera.fallback = 'no_existe';
    expect(codes({ ...rawContent, animations: a })).toContain('animations.json:unknown_ref');
  });

  it('claves de assets duplicadas entre grupos se rechazan; un atlas sin atlasJson también', () => {
    const m = clone(rawContent.assetsManifest) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    m.groups['scenario:x'] = [{ key: 'granja_base', type: 'image', url: 'x.png' }];
    expect(codes({ ...rawContent, assetsManifest: m })).toContain('assets-manifest.json:duplicate');
    const n = clone(rawContent.assetsManifest) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    delete n.groups.game[0].atlasJson;
    expect(codes({ ...rawContent, assetsManifest: n })).toContain('assets-manifest.json:missing_required');
  });
});
