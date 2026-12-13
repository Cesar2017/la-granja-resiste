import type { DifficultyDef } from '../content/schemas/difficulty';
import type { LevelDef } from '../content/schemas/levels';

/**
 * Aplica una dificultad a un nivel: escala el presupuesto de las oleadas y los granos iniciales. **Nunca** toca la vida ni la
 * velocidad de nada (el esquema no lo admite). Con `normal` devuelve el mismo nivel.
 */
export function applyDifficulty(level: LevelDef, difficulty: DifficultyDef, defaultStartGrains: number): LevelDef {
  if (difficulty.waveBudgetMul === 1 && difficulty.startingGrainsMul === 1) return level;
  const segments = level.script.segments.map((s) => (s.type === 'wave' ? { ...s, budget: s.budget * difficulty.waveBudgetMul } : s));
  const startGrains = Math.round((level.startGrains ?? defaultStartGrains) * difficulty.startingGrainsMul);
  return { ...level, startGrains, script: { segments } };
}
