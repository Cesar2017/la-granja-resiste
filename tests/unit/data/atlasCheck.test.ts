import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTENT, loadContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { AnimationsFileSchema, crossCheckAnimationsAtlas, frameNamesOf } from '../../../src/game/content/schemas/animations';

const must = <T>(v: T | undefined): T => {
  if (v === undefined) throw new Error('valor ausente en la prueba');
  return v;
};
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const readFrames = (file: string): string[] =>
  Object.keys((JSON.parse(readFileSync(join(process.cwd(), 'public', 'assets', 'atlases', file), 'utf8')) as { frames: object }).frames);

/** Todos los atlas de public/assets/atlases (los de plantas v2 son `pl_<planta>`, uno por planta). */
const realAtlases = (): Record<string, string[]> =>
  Object.fromEntries(readdirSync(join(process.cwd(), 'public', 'assets', 'atlases')).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), readFrames(f)]));
const animations = () => loadContent(rawContent).get(CONTENT.animations);

describe('animations.json ↔ atlas generado', () => {
  it('los datos reales cuadran con los atlas reales (sin errores)', () => {
    expect(crossCheckAnimationsAtlas(animations(), realAtlases()).issues).toEqual([]);
  });

  it('los 41 personajes y los 16 ciclos de caminata (8 normales + 8 fieras) referencian fotogramas que existen', () => {
    const data = animations();
    const frames = realAtlases();
    expect(Object.keys(data.characters)).toHaveLength(41);
    let walkFrames = 0;
    for (const c of Object.values(data.characters)) {
      expect(frames[c.atlas]).toContain(c.frame);
      for (const clip of Object.values(c.clips)) {
        if (clip.type === 'frames') {
          if (c.atlas === 'ants_walk' || c.atlas === 'ants_walk_fiero' || c.atlas === 'granja_base') walkFrames += frameNamesOf(clip).length;
          for (const n of frameNamesOf(clip)) expect(frames[clip.atlas ?? c.atlas]).toContain(n);
        }
      }
    }
    expect(walkFrames).toBe(96);
  });

  it('sin referenciar solo quedan los 6 poderes y los 4 elementos de escenario; los dos atlas de caminata se usan enteros', () => {
    const { unused } = crossCheckAnimationsAtlas(animations(), realAtlases());
    expect([...(unused['granja_base'] ?? [])].sort()).toEqual(
      [...must(realAtlases()['granja_base']).filter((f) => f.startsWith('ui/') || f.startsWith('scene/'))].sort(),
    );
    expect(unused['ants_walk']).toBeUndefined();
    expect(unused['ants_walk_fiero']).toBeUndefined();
  });

  it('un fotograma base inexistente es unknown_ref', () => {
    const a = clone(rawContent.animations) as { characters: Record<string, { frame: string }> };
    must(a.characters['ant_obrera']).frame = 'ant/no_existe';
    const r = crossCheckAnimationsAtlas(AnimationsFileSchema.parse(a), realAtlases());
    expect(r.issues.map((i) => i.path)).toContain('characters.ant_obrera.frame');
    expect(r.issues[0]?.code).toBe('unknown_ref');
  });

  it('un clip de fotogramas que sale del rango del atlas se detecta', () => {
    const a = clone(rawContent.animations) as { characters: Record<string, { clips: Record<string, { frames: { end: number } }> }> };
    must(must(a.characters['ant_obrera']).clips['walk_frames']).frames.end = 6; // el atlas solo llega a 05
    const r = crossCheckAnimationsAtlas(AnimationsFileSchema.parse(a), realAtlases());
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]?.message).toContain('antwalk/obrera/06');
  });

  it('un atlas que no está en el manifiesto se detecta', () => {
    const r = crossCheckAnimationsAtlas(animations(), { granja_base: realAtlases()['granja_base'] ?? [] });
    expect(r.issues.some((i) => i.message.includes('"ants_walk"'))).toBe(true);
  });

  it('frameNamesOf: prefijo con ceros, rango descendente y lista explícita', () => {
    expect(frameNamesOf({ type: 'frames', frames: { prefix: 'a/', start: 0, end: 2, zeroPad: 2 }, fps: 1, repeat: -1, yoyo: false })).toEqual(['a/00', 'a/01', 'a/02']);
    expect(frameNamesOf({ type: 'frames', frames: { prefix: 'a', start: 2, end: 0, zeroPad: 1 }, fps: 1, repeat: -1, yoyo: false })).toEqual(['a2', 'a1', 'a0']);
    expect(frameNamesOf({ type: 'frames', frames: ['x', 'y'], fps: 1, repeat: -1, yoyo: false })).toEqual(['x', 'y']);
  });
});
