/**
 * Lógica pura del minimapa del nido y de la cámara de la Reina (SYSTEMS_SPECIFICATION §16): qué cámaras de las pequeñas
 * hay que mostrar y qué dibujar en la «maqueta» del túnel. Sin Phaser, para probarlo en Node.
 */
import type { SegmentKind } from '../../game/waves/WaveDirector';
import { hash01 } from '../environment/look';

export type ChamberState = 'done' | 'current' | 'next';

export interface Chamber {
  readonly kind: SegmentKind;
  readonly state: ChamberState;
}

/** Una cámara del túnel por segmento del guion: las ya pasadas, la actual y las que vienen. `index` −1 = aún no empezó. */
export function chambers(kinds: readonly SegmentKind[], index: number): Chamber[] {
  return kinds.map((kind, i) => ({ kind, state: i < index ? 'done' : i === index ? 'current' : 'next' }));
}

/** Colores de cada tipo de segmento en la maqueta (provisionales). */
export const CHAMBER_COLORS: Readonly<Record<SegmentKind, number>> = {
  calm: 0x5d8a46,
  wave: 0xc58a3b,
  mid: 0xd9682f,
  final: 0xb02a2a,
  boss: 0x7a35b8,
};

/** Cuántos puntos-hormiga caben en el túnel. */
export const MAX_TUNNEL_DOTS = 24;

/** Posiciones x (0..width) de los puntos-hormiga que marchan por el túnel hacia la salida (izquierda), en el instante `t`. */
export function tunnelDots(alive: number, t: number, width: number): number[] {
  const n = Math.min(MAX_TUNNEL_DOTS, Math.max(0, Math.floor(alive)));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const speed = 14 + hash01(i * 5 + 1) * 10;
    const start = hash01(i * 5) * width;
    out.push((((start - t * speed) % width) + width) % width);
  }
  return out;
}

export interface AntLike {
  readonly typeId: string;
  readonly lane: number;
  readonly x: number;
  readonly laneVisual: number;
}

/** La primera Reina viva (la cámara de seguimiento la persigue), o null si no hay. */
export function findQueen<T extends AntLike>(ants: readonly T[]): T | null {
  return ants.find((a) => a.typeId === 'reina') ?? null;
}

/** Cámaras pequeñas visibles: el minimapa durante un nivel; la de la Reina solo si hay una Reina, y ninguna con el plano abierto. */
export function visibleMiniCameras(opts: { hasLevel: boolean; queenAlive: boolean; plannerOpen: boolean }): { nest: boolean; queen: boolean } {
  if (opts.plannerOpen) return { nest: false, queen: false };
  return { nest: opts.hasLevel, queen: opts.queenAlive };
}
