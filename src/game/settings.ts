import { z } from 'zod';
import { Ratio } from '../engine/data/common';
import { COLORBLIND_MODES, TEXT_SCALES } from '../engine/input/AccessibilityManager';

export const SETTINGS_KEY = 'lgr:settings';

/** Ajustes del jugador. Crece con las fases (controles y cámaras en la 11, accesibilidad completa en la 12). */
export const SettingsSchema = z.strictObject({
  version: z.literal(1),
  audio: z.strictObject({ master: Ratio, music: Ratio, sfx: Ratio }),
  accessibility: z.strictObject({
    reduceCameraMotion: z.boolean(),
    /** Zoom «ojo de hormiga» al sonar el aviso de avalancha (se puede desactivar, Q8). */
    antEyeCamera: z.boolean(),
    /** Recoger migas pasando el cursor, sin hacer clic. */
    autoCollectCrumbs: z.boolean(),
    /** Tamaño del texto de toda la interfaz. */
    textScale: z.enum(TEXT_SCALES).default('normal'),
    /** Filtro de color para daltonismo (necesita WebGL). */
    colorblind: z.enum(COLORBLIND_MODES).default('ninguno'),
    /** Zurdos: los botones táctiles pasan al borde izquierdo. */
    leftHanded: z.boolean().default(false),
  }),
  /** Controles: solo lo que el jugador reasignó respecto a los valores por defecto (acción → lista de controles). */
  input: z.strictObject({ bindingsDelta: z.record(z.string(), z.array(z.string())).default({}) }).default({ bindingsDelta: {} }),
  /** Tutorial del primer nivel: `done` cuando se terminó o se saltó (se puede volver a ver desde Ajustes). */
  tutorial: z.strictObject({ done: z.boolean() }).default({ done: false }),
  /** Última selección de objetos por nivel (id del nivel → ids de objetos, en orden de ranura). */
  loadouts: z.record(z.string(), z.array(z.string())).default({}),
});

export type Settings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  audio: { master: 0.8, music: 0.7, sfx: 0.8 },
  accessibility: { reduceCameraMotion: false, antEyeCamera: true, autoCollectCrumbs: false, textScale: 'normal', colorblind: 'ninguno', leftHanded: false },
  input: { bindingsDelta: {} },
  tutorial: { done: false },
  loadouts: {},
};
