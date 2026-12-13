import { z } from 'zod';
import { Provisional, Ratio, Seconds } from '../../../engine/data/common';

/** Esquema de `balance.json` (DATA_CONFIGURATION §10). Casi todo es [prov] hasta la Fase 12. */
export const BalanceSchema = z.strictObject({
  sim: z.strictObject({
    tickRate: z.number().int().positive(),
    maxTicksPerFrame: z.number().int().positive(),
  }),
  economy: z.strictObject({
    /** Granos con los que empieza la partida ([prov]). */
    startGrains: z.number().int().nonnegative(),
    crumbValue: z.number().int().nonnegative(),
    crumbTtl: Seconds,
  }),
  pheromone: z.strictObject({
    halfLife: z.number().positive(),
    workerDeposit: Ratio,
    followThreshold: Ratio,
    straightBias: z.number().positive(),
    avalancheIntensity: z.number().positive(),
    sprinklerErasePulse: Ratio,
    diffusion: Ratio,
  }),
  lanes: z.strictObject({
    contactOffset: z.number().nonnegative(),
    laneChangeAtMidpoint: Ratio,
  }),
  /** Aviso y calma de las avalanchas [canon 5 s y 15 s]; separación de la columna [prov]. */
  waves: z.strictObject({ warning: Seconds, calmAfterAvalanche: Seconds, avalancheSpacing: z.number().positive() }),
  rules: z.strictObject({ granaryHealth: z.number().positive() }),
  /** Director adaptativo (SYSTEMS_SPECIFICATION §13). Todo [prov]. */
  director: z.strictObject({
    evalEvery: z.number().positive(),
    recentWindow: z.number().positive(),
    easyIf: z.strictObject({
      minGrains: z.number().nonnegative(),
      maxGranaryDamageRecent: z.number().nonnegative(),
      maxAntsPastCol: z.strictObject({ col: z.number(), count: z.number().int().nonnegative() }),
    }),
    hardIf: z.strictObject({ granaryDamageRecent: z.number().positive(), antsPastCol: z.strictObject({ col: z.number(), count: z.number().int().positive() }) }),
    easyBonus: z.strictObject({ antIds: z.array(z.string()).min(1), maxExtraPerWave: z.literal(1) }),
    hardDelay: z.strictObject({ seconds: z.number().positive(), maxTotal: z.number().positive() }),
  }),
  pools: z.strictObject({
    ant: z.number().int().positive(),
    projectile: z.number().int().positive(),
    pickup: z.number().int().positive(),
    fx: z.number().int().positive(),
  }),
  fx: z.strictObject({ maxParticles: z.number().int().positive() }),
  provisional: Provisional,
});

export type Balance = z.infer<typeof BalanceSchema>;
