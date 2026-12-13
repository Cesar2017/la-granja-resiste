import { describe, expect, it } from 'vitest';
import { MAX_TUNNEL_DOTS, chambers, findQueen, tunnelDots, visibleMiniCameras } from '../../../src/presentation/cameras/nestMap';

describe('minimapa del nido', () => {
  it('una cámara del túnel por segmento: pasadas, actual y próximas', () => {
    const list = chambers(['calm', 'wave', 'mid', 'wave', 'final'], 2);
    expect(list.map((c) => c.state)).toEqual(['done', 'done', 'current', 'next', 'next']);
    expect(list.map((c) => c.kind)).toEqual(['calm', 'wave', 'mid', 'wave', 'final']);
  });

  it('antes de empezar todo está por venir', () => {
    expect(chambers(['calm', 'final'], -1).every((c) => c.state === 'next')).toBe(true);
    expect(chambers([], 0)).toEqual([]);
  });

  it('los puntos-hormiga están en el túnel, son reproducibles y se limitan', () => {
    const a = tunnelDots(10, 3.2, 176);
    expect(a).toHaveLength(10);
    expect(tunnelDots(10, 3.2, 176)).toEqual(a);
    for (const x of tunnelDots(500, 17, 176)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(176);
    }
    expect(tunnelDots(500, 0, 176)).toHaveLength(MAX_TUNNEL_DOTS);
    expect(tunnelDots(0, 0, 176)).toEqual([]);
    expect(tunnelDots(5, 1, 176)).not.toEqual(tunnelDots(5, 2, 176)); // avanzan con el tiempo
  });
});

describe('cámara de la Reina', () => {
  const ant = (typeId: string, x: number) => ({ typeId, lane: 2, x, laneVisual: 2 });

  it('encuentra a la Reina entre las hormigas, o ninguna', () => {
    expect(findQueen([ant('obrera', 7), ant('reina', 8.5), ant('soldado', 3)])?.x).toBe(8.5);
    expect(findQueen([ant('obrera', 7)])).toBeNull();
    expect(findQueen([])).toBeNull();
  });

  it('cuándo se ve cada cámara pequeña', () => {
    expect(visibleMiniCameras({ hasLevel: true, queenAlive: false, plannerOpen: false })).toEqual({ nest: true, queen: false });
    expect(visibleMiniCameras({ hasLevel: true, queenAlive: true, plannerOpen: false })).toEqual({ nest: true, queen: true });
    expect(visibleMiniCameras({ hasLevel: false, queenAlive: false, plannerOpen: false })).toEqual({ nest: false, queen: false });
    expect(visibleMiniCameras({ hasLevel: true, queenAlive: true, plannerOpen: true })).toEqual({ nest: false, queen: false });
  });
});
