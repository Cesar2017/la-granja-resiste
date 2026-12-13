import { CONTENT } from '../../game/content/loadContent';
import type { MatchSession } from '../../game/session';
import type { BoardProjection } from '../projection/BoardProjection';
import { AntView, type WalkStyle } from './AntView';
import type { PuppetDeps } from './PuppetView';

/** Velocidad de referencia del ciclo de animación (px/s a ritmo 1); la misma que usó el desfile de la Fase 2. */
const REFERENCE_PX_PER_SEC = 36;
/** Distancia de los pies al centro del carril. */
const FEET_OFFSET = 26;
/** Cuánto vuela por encima del suelo una alada (px); la púa al aire del cactus sube hasta esa altura. */
const AIR_LIFT = 34;

/**
 * Mantiene una `AntView` por cada hormiga de la simulación. Las crea y destruye con los eventos
 * (`ant/spawned`, `ant/removed`) y en cada fotograma las coloca interpolando entre el tick anterior y el actual.
 * Solo lee la simulación: nunca la modifica.
 */
export class AntLayer {
  private readonly views = new Map<number, AntView>();
  private readonly cellWidth: number;
  private readonly off: Array<() => void> = [];

  constructor(
    private readonly deps: PuppetDeps,
    private readonly session: MatchSession,
    private readonly projection: BoardProjection,
    private readonly style: WalkStyle = 'frames',
  ) {
    this.cellWidth = projection.cellRect({ row: 0, col: 0 }).width;
    this.off.push(
      session.events.on('ant/spawned', (e) => this.add(e.id, e.typeId)),
      session.events.on('ant/removed', (e) => this.remove(e.id)),
    );
  }

  get count(): number {
    return this.views.size;
  }

  /** `alpha` ∈ [0,1): fracción del tick que ya pasó (lo devuelve `MatchSession.advance`). */
  render(alpha: number): void {
    for (const a of this.session.snapshot().ants) {
      const view = this.views.get(a.id) ?? this.add(a.id, a.typeId);
      const x = a.prevX + (a.x - a.prevX) * alpha;
      const lane = a.prevLaneVisual + (a.laneVisual - a.prevLaneVisual) * alpha;
      const p = this.projection.worldToScreen({ lane, x });
      view.setPosition(p.x, p.y + FEET_OFFSET - (a.layer === 'air' ? AIR_LIFT : 0));
      view.setAlpha(a.layer === 'under' ? 0.35 : 1);
      view.setFlipped(a.dir > 0);
      view.setDepth(this.projection.depthOf(lane));
    }
  }

  destroy(): void {
    for (const off of this.off) off();
    this.off.length = 0;
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
  }

  private add(id: number, typeId: string): AntView {
    const existing = this.views.get(id);
    if (existing) return existing;
    const speed = this.session.ctx.content.getById(CONTENT.ants, typeId).speed;
    const view = new AntView(this.deps, typeId, { phase: (id * 0.07) % 1 });
    view.setWalkStyle(this.style);
    view.setSpeedMul((speed * this.cellWidth) / REFERENCE_PX_PER_SEC);
    this.views.set(id, view);
    return view;
  }

  private remove(id: number): void {
    const view = this.views.get(id);
    if (!view) return;
    view.destroy();
    this.views.delete(id);
  }
}
