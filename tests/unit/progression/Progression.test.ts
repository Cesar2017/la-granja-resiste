import { describe, expect, it } from 'vitest';
import {
  complete,
  filterUnlocked,
  initialProgress,
  isLevelUnlocked,
  nextLevel,
  reconcile,
  totalStars,
  type ProgressionRules,
} from '../../../src/engine/progression';

const rules: ProgressionRules = {
  levelOrder: ['a', 'b', 'c'],
  initial: { levels: ['a'], defenses: ['x', 'y'], abilities: ['r'] },
  unlocks: [
    { onComplete: 'a', unlock: { levels: ['b'], defenses: ['z'], abilities: ['g'] } },
    { onComplete: 'b', unlock: { levels: ['c'], defenses: ['w', 'v'], abilities: [] } },
  ],
};
const win = (levelId: string, stars = 3, time = 100, granaryLeft = 1) => ({ levelId, stars, time, granaryLeft });

describe('progresión por desbloqueos', () => {
  it('un perfil nuevo solo tiene lo inicial', () => {
    const s = initialProgress(rules);
    expect(s.unlocked).toEqual(rules.initial);
    expect(isLevelUnlocked(s, 'a')).toBe(true);
    expect(isLevelUnlocked(s, 'b')).toBe(false);
    expect(totalStars(s)).toBe(0);
  });

  it('ganar el nivel 1 desbloquea las plantas, el poder y el nivel siguiente', () => {
    const r = complete(rules, initialProgress(rules), win('a', 2));
    expect(r.firstClear).toBe(true);
    expect(r.newlyUnlocked).toEqual({ levels: ['b'], defenses: ['z'], abilities: ['g'] });
    expect(r.state.unlocked.defenses).toEqual(['x', 'y', 'z']);
    expect(isLevelUnlocked(r.state, 'b')).toBe(true);
    expect(isLevelUnlocked(r.state, 'c')).toBe(false);
  });

  it('desbloqueos encadenados: a → b → c', () => {
    let s = initialProgress(rules);
    s = complete(rules, s, win('a')).state;
    const r = complete(rules, s, win('b'));
    expect(r.newlyUnlocked.defenses).toEqual(['w', 'v']);
    expect(isLevelUnlocked(r.state, 'c')).toBe(true);
    expect(r.state.unlocked.defenses).toEqual(['x', 'y', 'z', 'w', 'v']);
  });

  it('volver a ganar no repite el desbloqueo y conserva la mejor puntuación y los récords', () => {
    let s = complete(rules, initialProgress(rules), win('a', 3, 200, 0.6)).state;
    const again = complete(rules, s, win('a', 1, 150, 0.4));
    s = again.state;
    expect(again.firstClear).toBe(false);
    expect(again.newlyUnlocked).toEqual({ levels: [], defenses: [], abilities: [] });
    expect(s.stars['a']).toBe(3); // la mejor
    expect(s.records['a']).toEqual({ bestTime: 150, granaryLeft: 0.6 });
  });

  it('una derrota (0 estrellas) o un nivel desconocido no cambian nada', () => {
    const s = initialProgress(rules);
    expect(complete(rules, s, win('a', 0)).state).toBe(s);
    expect(complete(rules, s, win('zzz')).state).toBe(s);
  });

  it('las estrellas se limitan a 3 y se suman en el total', () => {
    let s = complete(rules, initialProgress(rules), win('a', 9)).state;
    expect(s.stars['a']).toBe(3);
    s = complete(rules, s, win('b', 2)).state;
    expect(totalStars(s)).toBe(5);
  });

  it('reconcile da lo inicial y lo de los niveles ya ganados a un perfil guardado antiguo', () => {
    const old = { unlocked: { levels: [], defenses: [], abilities: [] }, stars: { a: 1, b: 2, borrado: 3 }, records: { borrado: { bestTime: 1 } } };
    const s = reconcile(rules, old);
    expect(s.unlocked.defenses).toEqual(['x', 'y', 'z', 'w', 'v']);
    expect(s.unlocked.levels).toEqual(['a', 'b', 'c']);
    expect(s.stars).toEqual({ a: 1, b: 2 }); // el nivel que ya no existe se descarta
    expect(s.records).toEqual({});
  });

  it('nextLevel y filterUnlocked respetan el orden', () => {
    expect(nextLevel(rules, 'a')).toBe('b');
    expect(nextLevel(rules, 'c')).toBeNull();
    expect(nextLevel(rules, 'nada')).toBeNull();
    expect(filterUnlocked(['z', 'x', 'q', 'y'], ['x', 'y', 'z'])).toEqual(['z', 'x', 'y']);
  });

  it('no modifica el estado de entrada (inmutable)', () => {
    const s = initialProgress(rules);
    const copy = JSON.stringify(s);
    complete(rules, s, win('a'));
    expect(JSON.stringify(s)).toBe(copy);
  });
});
