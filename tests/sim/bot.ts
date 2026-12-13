import { Rng } from '../../src/engine/core/Rng';
import { CONTENT, loadContent } from '../../src/game/content/loadContent';
import { applyDifficulty } from '../../src/game/levels/difficulty';
import { rawContent } from '../../src/game/content/rawContent';
import type { LevelDef } from '../../src/game/content/schemas/levels';
import type { MatchResult } from '../../src/game/rules/GameRules';
import { MatchSession } from '../../src/game/session';

/** Una orden de construcción del bot: se hace en orden, la primera que falte y se pueda pagar. */
interface Build {
  readonly defId: string;
  readonly row: number;
  readonly col: number;
}

export interface BotOptions {
  readonly seed: number;
  /** Segundos que tarda el bot en reaccionar a un aviso de avalancha. */
  readonly reaction?: number;
  readonly maxSeconds?: number;
  readonly levelId?: string;
  /** Cuánta pericia tiene (por defecto el bot «perfecto» de siempre: sin fallos). */
  readonly skill?: SkillName;
  /** Dificultad de `difficulty.json` (por defecto `normal`, sin cambios). */
  readonly difficulty?: string;
}

export type SkillName = 'perfecto' | 'medio' | 'torpe';

/** Cómo falla el bot: todo sale de un `Rng` con la semilla de la partida (reproducible). */
export interface Skill {
  /** Cada cuántos segundos «mira» la partida. */
  readonly think: number;
  /** Probabilidad de recoger cada miga en cada mirada. */
  readonly crumb: number;
  /** Probabilidad de construir algo en una mirada. */
  readonly act: number;
  /** Probabilidad de construir otra pieza del plan en vez de la prioritaria. */
  readonly slip: number;
  /** Retraso (s) en reaccionar a un aviso de avalancha: mínimo y máximo. */
  readonly reaction: readonly [number, number];
  /** Probabilidad de no reaccionar al aviso. */
  readonly missWarning: number;
}

export const SKILLS: Readonly<Record<SkillName, Skill>> = {
  perfecto: { think: 0.5, crumb: 1, act: 1, slip: 0, reaction: [2, 2], missWarning: 0 },
  medio: { think: 1, crumb: 0.75, act: 0.6, slip: 0.15, reaction: [3, 8], missWarning: 0.15 },
  torpe: { think: 1.5, crumb: 0.5, act: 0.4, slip: 0.3, reaction: [5, 12], missWarning: 0.35 },
};

export interface BotRun {
  readonly result: MatchResult | null;
  readonly seconds: number;
  readonly session: MatchSession;
  /** Colocaciones hechas durante el aviso de avalancha (para comprobar que la reacción llega a tiempo). */
  readonly warningPlacements: number;
}

const LANE_ORDER = [2, 1, 3, 0, 4];
/** Una hormiga más allá de esta posición (casillas) ya se coló pasada la última línea de tiradores. */
const LEAK_X = 2.6;
/** Qué pone en el carril de la avalancha cuando llega el aviso (en este orden, lo que alcance). */
const REACTION: ReadonlyArray<readonly [string, number]> = [['gallina', 5], ['gallina', 2], ['fardo_paja', 1]];

/** Qué hace el bot en cada nivel con los objetos que el jugador ya tiene ahí (los desbloqueados al empezarlo). */
export interface Strategy {
  readonly order: Build[];
  /** Lo que pone en el carril de la avalancha cuando llega el aviso (en este orden, lo que alcance): objeto y columna. */
  readonly reaction: ReadonlyArray<readonly [string, number]>;
}

/** Estrategia del nivel 1: molinos al fondo, una gallina y un fardo por carril, más molinos y gallinas de refuerzo. */
export function buildOrder(): Build[] {
  const order: Build[] = [
    { defId: 'molino_viento', row: 2, col: 0 },
    { defId: 'molino_viento', row: 1, col: 0 },
  ];
  // La gallina solo alcanza a la hormiga que la está mordiendo (alcance 1 desde su casilla): va al frente, sin fardo delante.
  for (const r of LANE_ORDER) order.push({ defId: 'gallina', row: r, col: 4 });
  order.push({ defId: 'molino_viento', row: 3, col: 0 }, { defId: 'molino_viento', row: 0, col: 0 }, { defId: 'molino_viento', row: 4, col: 0 });
  // Segunda línea: cuando cae la primera gallina, la siguiente ya está lista; los fardos detrás frenan lo que se cuele.
  for (const r of LANE_ORDER) order.push({ defId: 'gallina', row: r, col: 3 });
  for (const r of LANE_ORDER) order.push({ defId: 'fardo_paja', row: r, col: 2 });
  return order;
}

interface Plan {
  /** Tiradores de la primera, la segunda y la tercera línea (de atrás hacia delante). */
  readonly shooters: readonly string[];
  readonly wall: string;
  /** Cuarta línea opcional (columna 7), cuando sobran granos. */
  readonly extra?: string;
  readonly reaction: ReadonlyArray<readonly [string, number]>;
}

/** Por nivel, con lo que ya se tiene al empezarlo según `progression.json` (ver ADR-048). */
const PLANS: Readonly<Record<string, Plan>> = {
  maizal_mediodia: { shooters: ['planta_guisante', 'planta_guisante'], wall: 'muro_calabaza', reaction: [['muro_calabaza', 5], ['gallina', 4], ['fardo_paja', 3]] },
  tarde_lluvia: { shooters: ['planta_guisante', 'catapulta_calabazas', 'planta_guisante'], wall: 'muro_calabaza', reaction: [['muro_calabaza', 5], ['catapulta_calabazas', 2], ['gallina', 4]] },
  establo_noche: { shooters: ['planta_cactus', 'planta_guisante', 'planta_cactus'], wall: 'muro_batata', reaction: [['muro_batata', 5], ['gallina', 4], ['planta_cactus', 1]] },
  frente_nido: { shooters: ['planta_cactus', 'catapulta_calabazas', 'planta_cactus'], extra: 'planta_cereza', wall: 'muro_batata', reaction: [['muro_batata', 5], ['planta_cactus', 1], ['gallina', 4]] },
};

/** Orden de construcción y reacción de un nivel: molinos, tiradores en profundidad, muros delante y refuerzos. */
export function strategyFor(levelId: string): Strategy {
  const plan = PLANS[levelId];
  if (!plan) return { order: buildOrder(), reaction: REACTION };
  const mill = (row: number): Build => ({ defId: 'molino_viento', row, col: 0 });
  const [a = 'planta_guisante', b = 'planta_guisante', c = 'planta_guisante'] = plan.shooters;
  // Economía primero: el trigo (25 granos, 2 granos/s) rinde más que el molino; se ponen en la columna 1.
  const order: Build[] = [mill(2), mill(1)];
  for (const r of LANE_ORDER) order.push({ defId: 'planta_trigo', row: r, col: 1 });
  for (const r of LANE_ORDER) order.push({ defId: a, row: r, col: 2 });
  order.push(mill(3), mill(0), mill(4));
  for (const r of LANE_ORDER) order.push({ defId: plan.wall, row: r, col: 4 });
  for (const r of LANE_ORDER) order.push({ defId: b, row: r, col: 3 });
  // Con la cartera llena se refuerza el frente: otra línea de tiradores delante y un segundo muro.
  for (const r of LANE_ORDER) order.push({ defId: c, row: r, col: 5 });
  for (const r of LANE_ORDER) order.push({ defId: plan.wall, row: r, col: 6 });
  if (plan.extra) for (const r of LANE_ORDER) order.push({ defId: plan.extra, row: r, col: 7 });
  return { order, reaction: plan.reaction };
}

/** ¿Se podría poner? Falta de granos no cuenta como «no»: el bot espera a juntarlos para no saltarse el orden de prioridades. */
function placeable(session: MatchSession, b: Build): boolean {
  const r = session.canPlace(b.defId, { row: b.row, col: b.col });
  return r.ok || r.reason === 'no_funds';
}

/** Juega un nivel entero sin Phaser con una estrategia fija: recoge migas, construye y reacciona a los avisos. */
export function playLevel(opts: BotOptions): BotRun {
  const content = loadContent(rawContent);
  const base = content.get(CONTENT.levels).find((l: LevelDef) => l.id === (opts.levelId ?? 'huerto_manana'));
  if (!base) throw new Error('nivel desconocido');
  const diff = opts.difficulty ? content.get(CONTENT.difficulty).find((d) => d.id === opts.difficulty) : undefined;
  if (opts.difficulty && !diff) throw new Error('dificultad desconocida');
  const level = diff ? applyDifficulty(base, diff, content.get(CONTENT.balance).economy.startGrains) : base;
  const session = new MatchSession({ content, seed: opts.seed, level });
  const skill = SKILLS[opts.skill ?? 'perfecto'];
  const rng = new Rng((opts.seed ^ 0xb07b07) >>> 0);
  const perfect = (opts.skill ?? 'perfecto') === 'perfecto';
  let reaction = opts.reaction ?? skill.reaction[0];
  const strategy = strategyFor(level.id);
  const order = strategy.order;
  const defCost = (id: string): number => content.getById(CONTENT.defenses, id).cost;
  let warnLane: number | null = null;
  let warnAt = 0;
  let warnDone = false;
  let warningPlacements = 0;
  session.events.on('wave/warning', (e) => {
    warnLane = e.lane;
    warnAt = session.ctx.rules.time;
    warnDone = !perfect && rng.next() < skill.missWarning;
    if (!perfect && opts.reaction === undefined) reaction = skill.reaction[0] + rng.next() * (skill.reaction[1] - skill.reaction[0]);
  });
  const dt = session.clock.fixedDt;
  const limit = Math.round((opts.maxSeconds ?? 600) / dt);
  const think = Math.round(skill.think / dt);
  for (let i = 0; i < limit && !session.result; i++) {
    session.step();
    if (i % think !== 0) continue;
    // 1. Migas: se recogen todas.
    for (const id of session.ctx.world.query('pickup')) if (!session.ctx.world.isPendingDestroy(id) && (perfect || rng.next() < skill.crumb)) session.enqueue({ type: 'collectPickup', id });
    // 2. Reacción al aviso (con retraso humano): tiza y refuerzo en el carril de la avalancha.
    if (warnLane !== null && !warnDone && session.ctx.rules.time - warnAt >= reaction) {
      warnDone = true;
      for (const [defId, col] of strategy.reaction) {
        const cell = { row: warnLane, col };
        if (session.grains >= defCost(defId) && session.canPlace(defId, cell).ok) {
          session.enqueue({ type: 'place', defId, cell });
          warningPlacements++;
        }
      }
    }
    // 2b. Cortadora atascada: solo el área o el arco la dañan; si no hay quien la alcance, se planta una cereza a su lado.
    if (session.grains >= defCost('planta_cereza')) {
      for (const a of session.snapshot().ants) {
        if (a.typeId !== 'cortadora' || a.x < 1.5) continue;
        const col = Math.floor(a.x);
        const spot = [col + 1, col, col - 1].find((c) => c >= 0 && c <= 8 && session.defenseAt({ row: a.lane, col: c }) === null && session.canPlace('planta_cereza', { row: a.lane, col: c }).ok);
        if (spot !== undefined) { session.enqueue({ type: 'place', defId: 'planta_cereza', cell: { row: a.lane, col: spot } }); break; }
      }
    }
    // 3. Construcción: la primera pieza del plan que falte y se pueda pagar.
    // La primera pieza que falte y se pueda poner (una casilla ocupada por una hormiga se salta); si no alcanza el dinero, se espera.
    // Tampoco se reconstruye detrás de una hormiga que ya se coló en el carril: sería regalarle comida eterna (ningún tirador la alcanza).
    const innermost = [Infinity, Infinity, Infinity, Infinity, Infinity];
    for (const a of session.snapshot().ants) if (a.layer !== 'air' && a.x < LEAK_X && a.x < (innermost[a.lane] ?? Infinity)) innermost[a.lane] = a.x;
    if (!perfect && rng.next() >= skill.act) continue;
    const open = order.filter((b) => session.defenseAt({ row: b.row, col: b.col }) === null && (b.col > 1 || innermost[b.row] === Infinity) && placeable(session, b));
    // Un fallo humano: se construye otra pieza del plan (la que pueda pagar) en vez de la que tocaba.
    const slip = !perfect && rng.next() < skill.slip ? open.filter((b) => session.grains >= defCost(b.defId)) : [];
    const next = slip.length > 0 ? slip[rng.int(0, slip.length - 1)] : open[0];
    if (next && session.grains >= defCost(next.defId)) session.enqueue({ type: 'place', defId: next.defId, cell: { row: next.row, col: next.col } });
  }
  return { result: session.result, seconds: session.ctx.rules.time, session, warningPlacements };
}
