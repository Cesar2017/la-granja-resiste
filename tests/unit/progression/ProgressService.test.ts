import { describe, expect, it } from 'vitest';
import { MemoryStorageAdapter } from '../../../src/engine/save';
import { CONTENT, loadContent, validateContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { toRules } from '../../../src/game/content/schemas/progression';
import { PROGRESS_KEY, ProgressService } from '../../../src/game/progression/ProgressService';

const content = loadContent(rawContent);
const def = content.get(CONTENT.progression);
const rules = toRules(def);
const win = (levelId: string, stars = 3) => ({ levelId, stars, time: 240, granaryLeft: 1 });
const make = (adapter = new MemoryStorageAdapter()) => ({ adapter, service: new ProgressService(adapter, rules) });

describe('progression.json (reparto de plantas por nivel)', () => {
  it('los 5 niveles van en orden y solo el primero está abierto', () => {
    expect(def.levelOrder).toEqual(['huerto_manana', 'maizal_mediodia', 'tarde_lluvia', 'establo_noche', 'frente_nido']);
    expect(def.initialUnlocks.levels).toEqual(['huerto_manana']);
  });

  it('empiezas con 6 objetos y la lluvia, y cada nivel ganado da el grupo previsto', () => {
    expect(def.initialUnlocks.defenses).toHaveLength(6);
    expect(def.initialUnlocks.abilities).toEqual(['lluvia']);
    expect(def.unlocks.map((u) => u.unlock.defenses.length)).toEqual([3, 5, 4, 6, 7]);
    expect(def.unlocks[0]?.unlock.defenses).toEqual(['planta_guisante', 'planta_cebada', 'muro_calabaza']);
    expect(def.unlocks[0]?.unlock.abilities).toEqual(['gallo_amanecer']);
  });

  it('con todos los niveles ganados se tienen los 31 objetos y los 6 poderes', () => {
    let s = new ProgressService(new MemoryStorageAdapter(), rules);
    return (async () => {
      for (const id of def.levelOrder) await s.recordWin(win(id));
      expect(s.current.unlocked.defenses).toHaveLength(content.get(CONTENT.defenses).length);
      expect(s.current.unlocked.abilities).toHaveLength(content.get(CONTENT.abilities).length);
      expect(s.current.unlocked.levels).toEqual(def.levelOrder);
      s = new ProgressService(new MemoryStorageAdapter(), rules);
      expect(s.current.unlocked.defenses).toHaveLength(6);
    })();
  });

  it('rechaza un objeto que no se desbloquea nunca, uno repetido y un nivel inalcanzable', () => {
    const base = structuredClone(rawContent.progression) as { unlocks: Array<{ unlock: { defenses: string[]; levels: string[] } }>; initialUnlocks: { defenses: string[] } };
    const codes = (p: unknown): string[] => validateContent({ ...rawContent, progression: p }).issues.map((i) => i.code);

    const missing = structuredClone(base);
    missing.unlocks[4]?.unlock.defenses.pop();
    expect(codes(missing)).toContain('unreachable');

    const dup = structuredClone(base);
    dup.initialUnlocks.defenses.push('planta_cactus');
    expect(codes(dup)).toContain('duplicate');

    const locked = structuredClone(base);
    if (locked.unlocks[0]) locked.unlocks[0].unlock.levels = [];
    expect(codes(locked)).toContain('unreachable');

    const unknown = structuredClone(base);
    unknown.initialUnlocks.defenses.push('no_existe');
    expect(codes(unknown)).toContain('unknown_ref');
  });
});

describe('ProgressService', () => {
  it('sin guardado empieza de cero y filtra la cartera del nivel por lo desbloqueado', async () => {
    const { service } = make();
    await service.load();
    expect(service.isLevelUnlocked('maizal_mediodia')).toBe(false);
    expect(service.availableDefenses(['planta_guisante', 'molino_viento', 'planta_trigo', 'muro_yuca'])).toEqual(['molino_viento', 'planta_trigo']);
    expect(service.availableAbilities(['gallo_amanecer', 'lluvia'])).toEqual(['lluvia']);
  });

  it('ganar guarda el avance y otra instancia (recargar la página) lo recupera', async () => {
    const { adapter, service } = make();
    await service.load();
    const r = await service.recordWin(win('huerto_manana', 2));
    expect(r.newlyUnlocked.defenses).toEqual(['planta_guisante', 'planta_cebada', 'muro_calabaza']);
    const again = new ProgressService(adapter, rules);
    await again.load();
    expect(again.isLevelUnlocked('maizal_mediodia')).toBe(true);
    expect(again.current.stars['huerto_manana']).toBe(2);
    expect(again.availableDefenses(['planta_guisante'])).toEqual(['planta_guisante']);
  });

  it('una derrota no se guarda', async () => {
    const { adapter, service } = make();
    await service.load();
    await service.recordWin(win('huerto_manana', 0));
    expect(await adapter.get(PROGRESS_KEY)).toBeNull();
  });

  it('un guardado corrupto o antiguo no rompe: se recupera con las reglas actuales', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.set(PROGRESS_KEY, '{no es json');
    const a = new ProgressService(adapter, rules);
    await a.load();
    expect(a.current.unlocked.levels).toEqual(['huerto_manana']);

    // Guardado de una versión anterior: el nivel 1 ganado pero sin los objetos nuevos que hoy desbloquea.
    await adapter.set(PROGRESS_KEY, JSON.stringify({ version: 1, unlocked: { levels: ['huerto_manana'], defenses: ['molino_viento'], abilities: ['lluvia'] }, stars: { huerto_manana: 3 }, records: {} }));
    const b = new ProgressService(adapter, rules);
    await b.load();
    expect(b.current.unlocked.defenses).toContain('planta_guisante');
    expect(b.isLevelUnlocked('maizal_mediodia')).toBe(true);
  });

  it('reset deja el perfil como nuevo', async () => {
    const { service } = make();
    await service.load();
    await service.recordWin(win('huerto_manana'));
    await service.reset();
    expect(service.isLevelUnlocked('maizal_mediodia')).toBe(false);
    expect(service.current.stars).toEqual({});
  });
});

describe('niveles borrador 2–5', () => {
  const levels = content.get(CONTENT.levels);

  it('cada nivel tiene su escenario y una sola avalancha final; el 5 acaba con la Reina', () => {
    expect(levels.map((l) => l.scenario)).toEqual(def.levelOrder);
    for (const l of levels) expect(l.script.segments.filter((s) => s.type === 'avalanche' && s.kind === 'final')).toHaveLength(1);
    const last = levels.find((l) => l.id === 'frente_nido')?.script.segments.at(-1);
    expect(last).toMatchObject({ type: 'boss', antId: 'reina' });
  });

  it('las avalanchas finales traen lo que dice la tabla del diseño', () => {
    const finalOf = (id: string) => {
      const s = levels.find((l) => l.id === id)?.script.segments.find((x) => x.type === 'avalanche' && x.kind === 'final');
      return s?.type === 'avalanche' ? s : null;
    };
    expect(finalOf('maizal_mediodia')?.crossLanes).toBe(2); // el rastro cruza 2 carriles
    expect(finalOf('tarde_lluvia')?.base.map((b) => b.antId)).toEqual(expect.arrayContaining(['puente', 'cortadora']));
    expect(finalOf('establo_noche')?.base.map((b) => b.antId)).toEqual(expect.arrayContaining(['alada', 'excavadora']));
  });
});
