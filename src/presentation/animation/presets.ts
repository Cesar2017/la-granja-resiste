import type { PresetId } from '../../game/content/schemas/animations';

/**
 * Pose de títere sumada a la pose base de la vista. Ángulos en radianes, desplazamientos en píxeles
 * (+y hacia abajo). Sin Phaser: los presets se prueban en Node.
 */
export interface PuppetPose {
  dx: number;
  dy: number;
  rot: number;
  sx: number;
  sy: number;
  alpha: number;
}

export type PresetParams = Readonly<Record<string, number>>;

export interface ProceduralPreset {
  readonly id: PresetId;
  /** Parámetros por defecto; el JSON solo declara los que cambia. */
  readonly defaults: PresetParams;
  /** Los presets periódicos arrancan en una fase distinta por vista para que no se muevan al unísono. */
  readonly randomPhase: boolean;
  /**
   * Función pura del tiempo local `t` (s): escribe la pose en `out` y la devuelve. Sin estado ni asignaciones.
   * El ritmo lo integra el reproductor en `t`, así la fase es continua al cambiar de ritmo.
   */
  sample(t: number, p: PresetParams, out: PuppetPose): PuppetPose;
  /** Un clip de un solo disparo termina; los periódicos nunca. */
  finished(t: number, p: PresetParams): boolean;
}

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

export function createPose(): PuppetPose {
  return { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1 };
}

export function resetPose(out: PuppetPose): PuppetPose {
  out.dx = 0;
  out.dy = 0;
  out.rot = 0;
  out.sx = 1;
  out.sy = 1;
  out.alpha = 1;
  return out;
}

export function copyPose(from: PuppetPose, to: PuppetPose): PuppetPose {
  to.dx = from.dx;
  to.dy = from.dy;
  to.rot = from.rot;
  to.sx = from.sx;
  to.sy = from.sy;
  to.alpha = from.alpha;
  return to;
}

/** Interpolación lineal de poses (`out` puede ser `a`). */
export function lerpPose(a: PuppetPose, b: PuppetPose, k: number, out: PuppetPose): PuppetPose {
  out.dx = a.dx + (b.dx - a.dx) * k;
  out.dy = a.dy + (b.dy - a.dy) * k;
  out.rot = a.rot + (b.rot - a.rot) * k;
  out.sx = a.sx + (b.sx - a.sx) * k;
  out.sy = a.sy + (b.sy - a.sy) * k;
  out.alpha = a.alpha + (b.alpha - a.alpha) * k;
  return out;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const num = (p: PresetParams, key: string): number => p[key] ?? 0;
const frac = (v: number): number => v - Math.floor(v);
const never = (): boolean => false;

const bobTilt: ProceduralPreset = {
  id: 'bob_tilt',
  defaults: { amp: 2.5, hz: 5, tilt: 3 },
  randomPhase: true,
  sample(t, p, out) {
    const a = TAU * num(p, 'hz') * t;
    resetPose(out);
    out.dy = -num(p, 'amp') * (0.5 - 0.5 * Math.cos(a)); // nunca por debajo del suelo
    out.rot = num(p, 'tilt') * DEG * Math.sin(a);
    return out;
  },
  finished: never,
};

const lunge: ProceduralPreset = {
  id: 'lunge',
  defaults: { dist: 6, squash: 0.9, hz: 2, dir: -1 },
  randomPhase: true,
  sample(t, p, out) {
    const u = frac(num(p, 'hz') * t);
    const e = u < 0.5 ? Math.sin(Math.PI * (u / 0.5)) : 0; // ida y vuelta en la primera mitad del ciclo
    const squash = 1 - num(p, 'squash');
    resetPose(out);
    out.dx = num(p, 'dir') * num(p, 'dist') * e;
    out.sx = 1 + squash * e;
    out.sy = 1 - squash * e;
    return out;
  },
  finished: never,
};

const breathe: ProceduralPreset = {
  id: 'breathe',
  defaults: { amp: 0.03, hz: 1 },
  randomPhase: true,
  sample(t, p, out) {
    const s = Math.sin(TAU * num(p, 'hz') * t);
    resetPose(out);
    out.sy = 1 + num(p, 'amp') * s;
    out.sx = 1 - num(p, 'amp') * 0.5 * s;
    return out;
  },
  finished: never,
};

const shake: ProceduralPreset = {
  id: 'shake',
  defaults: { amp: 1, hz: 18, rot: 0 },
  randomPhase: true,
  sample(t, p, out) {
    const s = Math.sin(TAU * num(p, 'hz') * t);
    resetPose(out);
    out.dx = num(p, 'amp') * s;
    out.rot = num(p, 'rot') * DEG * s;
    return out;
  },
  finished: never,
};

const float: ProceduralPreset = {
  id: 'float',
  defaults: { lift: 18, amp: 3, hz: 1.2, tilt: 2 },
  randomPhase: true,
  sample(t, p, out) {
    const a = TAU * num(p, 'hz') * t;
    resetPose(out);
    out.dy = -num(p, 'lift') - num(p, 'amp') * Math.sin(a);
    out.rot = num(p, 'tilt') * DEG * Math.sin(a + 1);
    return out;
  },
  finished: never,
};

const topple: ProceduralPreset = {
  id: 'topple',
  defaults: { dur: 0.5, angle: 90, fadeStart: 0.6 },
  randomPhase: false,
  sample(t, p, out) {
    const u = clamp01(t / Math.max(1e-6, num(p, 'dur')));
    const fadeStart = Math.min(0.999, num(p, 'fadeStart'));
    resetPose(out);
    out.rot = num(p, 'angle') * DEG * u * u; // acelera como una caída
    out.alpha = 1 - clamp01((u - fadeStart) / (1 - fadeStart));
    return out;
  },
  finished: (t, p) => t >= num(p, 'dur'),
};

const peck: ProceduralPreset = {
  id: 'peck',
  defaults: { tilt: 15, hz: 1.5, dir: 1 },
  randomPhase: true,
  sample(t, p, out) {
    const s = Math.max(0, Math.sin(TAU * num(p, 'hz') * t));
    resetPose(out);
    out.rot = num(p, 'dir') * num(p, 'tilt') * DEG * s * s;
    return out;
  },
  finished: never,
};

const recoil: ProceduralPreset = {
  id: 'recoil',
  defaults: { dist: 8, dur: 0.25, dir: 1, period: 0 },
  randomPhase: false,
  sample(t, p, out) {
    const dur = Math.max(1e-6, num(p, 'dur'));
    const period = num(p, 'period');
    const local = period > 0 ? t - Math.floor(t / period) * period : t;
    const e = local >= dur ? 0 : Math.sin(Math.PI * (local / dur));
    resetPose(out);
    out.dx = -num(p, 'dir') * num(p, 'dist') * e; // hacia atrás respecto a donde mira
    return out;
  },
  finished: (t, p) => num(p, 'period') <= 0 && t >= num(p, 'dur'),
};

const pulse: ProceduralPreset = {
  id: 'pulse',
  defaults: { amp: 0.08, hz: 1.5 },
  randomPhase: true,
  sample(t, p, out) {
    const s = 1 + num(p, 'amp') * (0.5 - 0.5 * Math.cos(TAU * num(p, 'hz') * t));
    resetPose(out);
    out.sx = s;
    out.sy = s;
    return out;
  },
  finished: never,
};

/** Tabla de presets. `Record<PresetId, …>` obliga a implementar todos los ids del esquema. */
export const PRESETS: Readonly<Record<PresetId, ProceduralPreset>> = {
  bob_tilt: bobTilt,
  lunge,
  breathe,
  shake,
  float,
  topple,
  peck,
  recoil,
  pulse,
};

/** Mezcla los valores por defecto del preset con los del JSON (se hace una vez por clip, no por frame). */
export function resolveParams(preset: ProceduralPreset, params: PresetParams): PresetParams {
  return { ...preset.defaults, ...params };
}
