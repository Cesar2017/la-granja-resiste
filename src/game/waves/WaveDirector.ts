import type { Rng } from '../../engine/core/Rng';
import { SpawnQueue, composeBudget } from '../../engine/waves';
import { createAnt } from '../ants/AntFactory';
import { CONTENT } from '../content/loadContent';
import type { LaneRule, LevelDef, Segment } from '../content/schemas/levels';
import type { Trail } from '../pheromones';
import type { SimContext } from '../session/SimContext';
import { AdaptiveDirector } from './AdaptiveDirector';

type Phase = 'start' | 'delay' | 'spawning' | 'calm' | 'done';

interface Spawn {
  readonly antId: string;
  readonly lane: number;
}

export type SegmentKind = 'wave' | 'mid' | 'final' | 'calm' | 'boss';

export interface WaveProgress {
  /** Segmento en curso (−1 antes de empezar) y total. */
  readonly index: number;
  readonly total: number;
  readonly phase: Phase;
  readonly kind: SegmentKind | null;
  /** Segundos hasta que aparece la primera hormiga de la avalancha en curso (0 si no hay aviso activo). */
  readonly warningLeft: number;
}

/** Cada cuánto se renueva el rastro de una avalancha mientras aparecen sus hormigas (evita que se evapore a mitad de columna). */
const TRAIL_REFRESH = 4;

/**
 * Director de oleadas (SYSTEMS_SPECIFICATION §13): recorre los segmentos del guion del nivel en orden.
 * - `wave`: reparte un presupuesto de amenaza entre el `pool` con pesos y las hace aparecer con `spacing`.
 * - `avalanche`: [canon] aviso 5 s antes con el rastro ya pintado, hormigas en columna por el carril de entrada
 *   (cantidad = base × entero de [min, max]) y 15 s de calma al terminar (salvo la final).
 * - `calm` y `boss`.
 * El director adaptativo solo retrasa el inicio de una oleada o le suma una Alada/Ladrona.
 */
export class WaveDirector {
  readonly adaptive: AdaptiveDirector;
  private index = -1;
  private phase: Phase = 'start';
  private wait = 0;
  private pending: Segment | null = null;
  private readonly queue = new SpawnQueue<Spawn>();
  private trail: Trail | null = null;
  private trailTimer = 0;
  private warningLeft = 0;

  constructor(
    private readonly level: LevelDef,
    private readonly rng: Rng,
    adaptive: AdaptiveDirector,
  ) {
    this.adaptive = adaptive;
  }

  get finished(): boolean {
    return this.phase === 'done';
  }

  /** Todo lo programado ya apareció (el guion no tiene nada pendiente de soltar). */
  get drained(): boolean {
    return this.queue.empty && this.phase !== 'spawning' && this.phase !== 'start';
  }

  /** Tipo de cada segmento del guion, en orden (el medidor de la interfaz lo dibuja). */
  kinds(): SegmentKind[] {
    return this.level.script.segments.map(kindOf);
  }

  progress(): WaveProgress {
    const seg = this.level.script.segments[this.index];
    return { index: this.index, total: this.level.script.segments.length, phase: this.phase, kind: seg ? kindOf(seg) : null, warningLeft: this.warningLeft };
  }

  update(dt: number, ctx: SimContext): void {
    if (this.phase === 'done') return;
    this.adaptive.update(dt, ctx);
    if (this.phase === 'start') this.next(ctx);
    for (const s of this.queue.advance(dt)) createAnt(ctx, s.antId, s.lane);
    if (this.warningLeft > 0) this.warningLeft = Math.max(0, this.warningLeft - dt);
    if (this.trail) {
      this.trailTimer += dt;
      if (this.trailTimer >= TRAIL_REFRESH && !this.queue.empty) {
        this.trailTimer = 0;
        ctx.trails.author(this.trail, 'add');
      }
    }
    switch (this.phase) {
      case 'delay':
        this.wait -= dt;
        if (this.wait <= 0 && this.pending) {
          const seg = this.pending;
          this.pending = null;
          this.begin(seg, ctx, false);
        }
        break;
      case 'calm':
        this.wait -= dt;
        if (this.wait <= 0) this.next(ctx);
        break;
      case 'spawning':
        if (this.queue.empty) this.afterSpawning(ctx);
        break;
      default:
        break;
    }
  }

  private next(ctx: SimContext): void {
    this.trail = null;
    this.index += 1;
    const seg = this.level.script.segments[this.index];
    if (!seg) {
      this.phase = 'done';
      ctx.events.queue('wave/scriptFinished', { time: ctx.rules.time });
      return;
    }
    this.begin(seg, ctx, true);
  }

  private begin(seg: Segment, ctx: SimContext, allowDelay: boolean): void {
    if (seg.type === 'calm') {
      this.phase = 'calm';
      this.wait = seg.duration;
      ctx.events.queue('wave/calm', { duration: seg.duration, index: this.index });
      return;
    }
    if (seg.type === 'wave') {
      const delay = allowDelay ? this.adaptive.takeDelay() : 0;
      if (delay > 0) {
        this.phase = 'delay';
        this.wait = delay;
        this.pending = seg;
        ctx.events.queue('director/delayed', { seconds: delay });
        return;
      }
      this.startWave(seg, ctx);
      return;
    }
    if (seg.type === 'boss') {
      this.queue.schedule(0, { antId: seg.antId, lane: seg.lane });
      this.phase = 'spawning';
      ctx.events.queue('wave/started', { index: this.index, kind: 'boss', count: 1 });
      return;
    }
    this.startAvalanche(seg, ctx);
  }

  private startWave(seg: Extract<Segment, { type: 'wave' }>, ctx: SimContext): void {
    const entries = seg.pool.map((p) => ({ id: p.antId, weight: p.weight, cost: ctx.content.getById(CONTENT.ants, p.antId).threat }));
    const ids = composeBudget(seg.budget, entries, this.rng);
    const bonus = this.adaptive.takeBonus((id) => ctx.content.get(CONTENT.ants).some((a) => a.id === id));
    if (bonus !== null) ids.push(bonus);
    ids.forEach((antId, i) => this.queue.schedule(i * seg.spacing, { antId, lane: this.laneFor(seg.lanes, ctx) }));
    this.phase = 'spawning';
    ctx.events.queue('wave/started', { index: this.index, kind: 'wave', count: ids.length });
  }

  private startAvalanche(seg: Extract<Segment, { type: 'avalanche' }>, ctx: SimContext): void {
    const mul = this.rng.int(seg.multiplier[0], seg.multiplier[1]);
    const lane = this.laneFor(seg.lane, ctx);
    const warning = ctx.balance.waves.warning;
    const spacing = ctx.balance.waves.avalancheSpacing;
    // El rastro se pinta con el aviso: da tiempo a desviarlo con tiza o borrarlo con el humo.
    this.trail = ctx.trails.planCrossingPath(lane, seg.crossLanes, this.rng, { intensity: ctx.balance.pheromone.avalancheIntensity, kind: 'avalanche' });
    ctx.trails.author(this.trail, 'add');
    this.trailTimer = 0;
    const ids: string[] = [];
    for (const b of seg.base) for (let i = 0; i < b.count * mul; i++) ids.push(b.antId);
    ids.forEach((antId, i) => this.queue.schedule(warning + i * spacing, { antId, lane }));
    this.warningLeft = warning;
    this.phase = 'spawning';
    ctx.events.queue('wave/warning', { kind: seg.kind, lane, seconds: warning, cells: this.trail.cells.map((s) => ({ row: s.c.row, col: s.c.col })) });
    ctx.events.queue('wave/started', { index: this.index, kind: seg.kind, count: ids.length });
  }

  private afterSpawning(ctx: SimContext): void {
    const seg = this.level.script.segments[this.index];
    const last = this.index >= this.level.script.segments.length - 1;
    if (seg?.type === 'avalanche' && !last) {
      this.phase = 'calm';
      this.wait = ctx.balance.waves.calmAfterAvalanche;
      this.trail = null;
      ctx.events.queue('wave/calm', { duration: this.wait, index: this.index });
      return;
    }
    this.next(ctx);
  }

  private laneFor(rule: LaneRule, ctx: SimContext): number {
    return rule === 'random' ? this.rng.int(0, ctx.grid.rows - 1) : rule.fixed;
  }
}

function kindOf(seg: Segment): SegmentKind {
  if (seg.type === 'avalanche') return seg.kind;
  return seg.type;
}
