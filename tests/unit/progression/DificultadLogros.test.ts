import { describe, expect, it } from 'vitest';
import { addStats, newAchievements } from '../../../src/engine/progression';
import { MemoryStorageAdapter } from '../../../src/engine/save';
import { CONTENT, loadContent, validateContent } from '../../../src/game/content/loadContent';
import { rawContent } from '../../../src/game/content/rawContent';
import { DifficultyDefSchema, DifficultyFileSchema, crossCheckDifficulty } from '../../../src/game/content/schemas/difficulty';
import { toRules } from '../../../src/game/content/schemas/progression';
import { applyDifficulty } from '../../../src/game/levels/difficulty';
import { ProgressService } from '../../../src/game/progression/ProgressService';

const content = loadContent(rawContent);
const rules = toRules(content.get(CONTENT.progression));
const achievements = content.get(CONTENT.achievements);
const difficulties = content.get(CONTENT.difficulty);
const level = (id: string) => {
  const found = content.get(CONTENT.levels).find((l) => l.id === id);
  if (!found) throw new Error(`falta el nivel ${id}`);
  return found;
};
const diff = (id: string) => {
  const found = difficulties.find((d) => d.id === id);
  if (!found) throw new Error(`falta la dificultad ${id}`);
  return found;
};
const win = (levelId: string, stars = 3, granaryLeft = 1) => ({ levelId, stars, time: 250, granaryLeft });

describe('dificultades', () => {
  it('el esquema no admite multiplicadores de vida ni de velocidad', () => {
    expect(DifficultyDefSchema.safeParse({ id: 'x', waveBudgetMul: 1, startingGrainsMul: 1, antHealthMul: 2 }).success).toBe(false);
    expect(DifficultyDefSchema.safeParse({ id: 'x', waveBudgetMul: 1, startingGrainsMul: 1, speedMul: 2 }).success).toBe(false);
  });

  it('exige una dificultad normal que valga 1 y 1', () => {
    const base = { waveBudgetMul: 1, startingGrainsMul: 1 };
    expect(crossCheckDifficulty(DifficultyFileSchema.parse([{ id: 'tranquila', ...base }])).map((i) => i.code)).toEqual(['missing_normal']);
    expect(crossCheckDifficulty(DifficultyFileSchema.parse([{ id: 'normal', waveBudgetMul: 1.1, startingGrainsMul: 1 }])).map((i) => i.code)).toEqual(['normal_changes_rules']);
    expect(crossCheckDifficulty(difficulties)).toEqual([]);
  });

  it('normal no cambia el nivel; tranquila y tormenta escalan solo oleadas y granos iniciales', () => {
    const l = level('maizal_mediodia');
    expect(applyDifficulty(l, diff('normal'), 150)).toBe(l);
    const calm = applyDifficulty(l, diff('tranquila'), 150);
    const storm = applyDifficulty(l, diff('tormenta'), 150);
    const budgets = (x: typeof l) => x.script.segments.flatMap((s) => (s.type === 'wave' ? [s.budget] : []));
    expect(budgets(calm).every((b, i) => b < (budgets(l)[i] ?? 0))).toBe(true);
    expect(budgets(storm).every((b, i) => b > (budgets(l)[i] ?? 0))).toBe(true);
    expect(calm.startGrains).toBeGreaterThan(storm.startGrains ?? 0);
    // El resto del guion (avalanchas, calmas, jefe) y la vida del granero quedan igual.
    expect(calm.script.segments.filter((s) => s.type !== 'wave')).toEqual(l.script.segments.filter((s) => s.type !== 'wave'));
    expect(calm.granaryHealth).toBe(l.granaryHealth);
  });

  it('un archivo con un campo de vida no valida', () => {
    const bad = validateContent({ ...rawContent, difficulty: [{ id: 'normal', waveBudgetMul: 1, startingGrainsMul: 1, antHealthMul: 1 }] });
    expect(bad.ok).toBe(false);
  });
});

describe('logros', () => {
  it('addStats suma sin mutar y newAchievements solo da los nuevos', () => {
    const a = { wins: 1 };
    const b = addStats(a, { wins: 1, crumbs: 10 });
    expect(a).toEqual({ wins: 1 });
    expect(b).toEqual({ wins: 2, crumbs: 10 });
    const rulesA = [{ id: 'a', stat: 'wins', gte: 1 }, { id: 'b', stat: 'wins', gte: 5 }];
    expect(newAchievements(rulesA, { wins: 2 }, [])).toEqual(['a']);
    expect(newAchievements(rulesA, { wins: 5 }, ['a'])).toEqual(['b']);
  });

  it('los logros de achievements.json apuntan a estadísticas conocidas y tienen nombre', () => {
    expect(achievements.length).toBeGreaterThanOrEqual(5);
    const bad = validateContent({ ...rawContent, achievements: [{ id: 'x', stat: 'inventada', gte: 1 }] });
    expect(bad.ok).toBe(false);
  });
});

describe('ProgressService: estadísticas, logros y dificultad', () => {
  const make = (adapter = new MemoryStorageAdapter()) => ({ adapter, service: new ProgressService(adapter, rules, undefined, achievements) });

  it('la primera victoria da «primera cosecha»; con 3 estrellas y granero intacto, los otros dos', async () => {
    const { service } = make();
    await service.load();
    const r = await service.recordWin(win('huerto_manana'), { antsDefeated: 80, crumbs: 40 });
    expect(r.newAchievements).toEqual(['primera_cosecha', 'granero_intacto', 'tres_estrellas']);
    expect(service.stats).toMatchObject({ wins: 1, antsDefeated: 80, crumbs: 40, levelsWon: 1 });
    const again = await service.recordWin(win('huerto_manana'), { antsDefeated: 80, crumbs: 40 });
    expect(again.newAchievements).toEqual([]);
  });

  it('una derrota no suma estadísticas ni logros', async () => {
    const { service } = make();
    await service.load();
    const r = await service.recordWin({ levelId: 'huerto_manana', stars: 0, time: 100, granaryLeft: 0 }, { antsDefeated: 9, crumbs: 9 });
    expect(r.newAchievements).toEqual([]);
    expect(service.stats).toEqual({});
  });

  it('todo se guarda: otra instancia ve la dificultad, las estadísticas y los logros', async () => {
    const { adapter, service } = make();
    await service.load();
    await service.setDifficulty('tormenta');
    await service.recordWin(win('huerto_manana'), { antsDefeated: 10, crumbs: 5 });
    const other = make(adapter).service;
    await other.load();
    expect(other.difficulty).toBe('tormenta');
    expect(other.achievements).toContain('primera_cosecha');
    expect(other.stats.wins).toBe(1);
  });

  it('un guardado antiguo (sin esos campos) se carga con dificultad normal', async () => {
    const { service } = make();
    await service.load();
    expect(service.difficulty).toBe('normal');
    expect(service.achievements).toEqual([]);
  });

  it('reset borra también logros, estadísticas y dificultad', async () => {
    const { service } = make();
    await service.load();
    await service.setDifficulty('tranquila');
    await service.recordWin(win('huerto_manana'), { antsDefeated: 1, crumbs: 1 });
    await service.reset();
    expect(service.difficulty).toBe('normal');
    expect(service.achievements).toEqual([]);
    expect(service.stats).toEqual({});
  });
});
