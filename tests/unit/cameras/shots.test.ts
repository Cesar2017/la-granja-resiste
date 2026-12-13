import { describe, expect, it } from 'vitest';
import {
  ANT_EYE_SECONDS,
  SHOT_PRIORITY,
  ShotQueue,
  ZOOM_MAX,
  ZOOM_MIN,
  clampView,
  clampZoom,
  shakeIntensity,
  shotAllowed,
  shotEnvelope,
  shotView,
} from '../../../src/presentation/cameras/shots';

const WORLD = { width: 1280, height: 720 };
const HOME = { zoom: 1, centerX: 640, centerY: 360 };
const FOCUS = { x: 1000, y: 400 };

describe('cola de tomas', () => {
  it('la victoria interrumpe el ojo de hormiga, y el ojo no interrumpe la victoria', () => {
    expect(SHOT_PRIORITY.victory).toBeGreaterThan(SHOT_PRIORITY.antEye);
    const q = new ShotQueue();
    expect(q.request('antEye', FOCUS)).toBe(true);
    expect(q.request('victory', FOCUS)).toBe(true);
    expect(q.active?.kind).toBe('victory');
    expect(q.request('antEye', FOCUS)).toBe(false);
    expect(q.active?.kind).toBe('victory');
  });

  it('una toma igual a la activa se descarta', () => {
    const q = new ShotQueue();
    expect(q.request('antEye', FOCUS)).toBe(true);
    expect(q.request('antEye', FOCUS)).toBe(false);
  });

  it('el ojo de hormiga dura 2 s [canon] y termina solo; la victoria se mantiene', () => {
    const q = new ShotQueue();
    q.request('antEye', FOCUS);
    for (let i = 0; i < 119; i++) q.update(1 / 60);
    expect(q.active?.kind).toBe('antEye');
    q.update(0.02);
    expect(ANT_EYE_SECONDS).toBe(2);
    expect(q.active).toBeNull();
    q.request('victory', FOCUS);
    q.update(60);
    expect(q.active?.kind).toBe('victory');
  });
});

describe('ajustes de accesibilidad', () => {
  it('reduceCameraMotion desactiva el ojo de hormiga, la foto y la sacudida', () => {
    expect(shotAllowed('antEye', { reduceMotion: true, antEyeEnabled: true })).toBe(false);
    expect(shotAllowed('victory', { reduceMotion: true, antEyeEnabled: true })).toBe(false);
    expect(shakeIntensity(0.01, true)).toBe(0);
    expect(shakeIntensity(0.01, false)).toBe(0.01);
  });

  it('el ojo de hormiga se puede desactivar sin quitar la foto de la victoria', () => {
    expect(shotAllowed('antEye', { reduceMotion: false, antEyeEnabled: false })).toBe(false);
    expect(shotAllowed('victory', { reduceMotion: false, antEyeEnabled: false })).toBe(true);
  });
});

describe('curvas y límites de la vista', () => {
  it('el ojo de hormiga parte de la vista normal, llega al zoom y vuelve', () => {
    expect(shotEnvelope('antEye', 0)).toBe(0);
    expect(shotEnvelope('antEye', 1)).toBe(1);
    expect(shotEnvelope('antEye', ANT_EYE_SECONDS)).toBe(0);
    const mid = shotView('antEye', 1, HOME, FOCUS, WORLD);
    expect(mid.view.zoom).toBeGreaterThan(1);
    expect(mid.view.centerX).toBeGreaterThan(HOME.centerX);
    const end = shotView('antEye', ANT_EYE_SECONDS, HOME, FOCUS, WORLD);
    expect(end.view).toEqual(HOME);
  });

  it('la foto de la victoria acaba con zoom y un giro leve, y la vista nunca se sale del mundo', () => {
    const end = shotView('victory', 10, HOME, FOCUS, WORLD);
    expect(end.view.zoom).toBeGreaterThan(1.1);
    expect(end.rotation).toBeGreaterThan(0);
    expect(end.rotation).toBeLessThan(0.1);
    const half = 1280 / end.view.zoom / 2;
    expect(end.view.centerX + half).toBeLessThanOrEqual(1280);
  });

  it('el zoom táctico se limita a 0,8–1,6 y el paneo a los bordes del mundo', () => {
    expect(clampZoom(0.1)).toBe(ZOOM_MIN);
    expect(clampZoom(9)).toBe(ZOOM_MAX);
    const v = clampView({ zoom: 1.6, centerX: -500, centerY: 9999 }, WORLD);
    expect(v.centerX).toBe(1280 / 1.6 / 2);
    expect(v.centerY).toBe(720 - 720 / 1.6 / 2);
    expect(clampView({ zoom: 0.8, centerX: 100, centerY: 100 }, WORLD)).toEqual({ zoom: 0.8, centerX: 640, centerY: 360 });
  });
});
