import { describe, expect, it } from 'vitest';
import { rawContent } from '../../../src/game/content/rawContent';
import { AnimationsFileSchema, PRESET_IDS, type AnimationsFile } from '../../../src/game/content/schemas/animations';
import { AnimationController } from '../../../src/presentation/animation/AnimationController';
import { AnimationRegistry } from '../../../src/presentation/animation/AnimationRegistry';
import { ProceduralAnimator, type PuppetTarget } from '../../../src/presentation/animation/ProceduralAnimator';
import { PRESETS, createPose, resolveParams, type PuppetPose } from '../../../src/presentation/animation/presets';

const DEG = Math.PI / 180;
const sample = (id: (typeof PRESET_IDS)[number], t: number, params: Record<string, number> = {}): PuppetPose => {
  const preset = PRESETS[id];
  return preset.sample(t, resolveParams(preset, params), createPose());
};
/** Compara poses sin distinguir -0 de 0. */
const REST: PuppetPose = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1 };
const expectRest = (p: PuppetPose): void => {
  for (const k of Object.keys(REST) as Array<keyof PuppetPose>) expect(p[k]).toBeCloseTo(REST[k], 12);
};
const maxOver = (f: (t: number) => number, from: number, to: number, steps = 2000): { min: number; max: number } => {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i <= steps; i++) {
    const v = f(from + ((to - from) * i) / steps);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return { min, max };
};

describe('presets (funciones puras)', () => {
  it('hay un preset por cada id del esquema', () => {
    expect(Object.keys(PRESETS).sort()).toEqual([...PRESET_IDS].sort());
    for (const id of PRESET_IDS) expect(PRESETS[id].id).toBe(id);
  });

  it('son deterministas y escriben en el objeto recibido sin crear otro', () => {
    for (const id of PRESET_IDS) {
      const preset = PRESETS[id];
      const p = resolveParams(preset, {});
      const out = createPose();
      expect(preset.sample(0.37, p, out)).toBe(out);
      expect(sample(id, 0.37)).toEqual(sample(id, 0.37));
    }
  });

  it('todos son continuos: ningún salto de pose entre dos instantes muy cercanos', () => {
    const dt = 1 / 600;
    for (const id of PRESET_IDS) {
      let prev = sample(id, 0);
      for (let t = dt; t < 2; t += dt) {
        const cur = sample(id, t);
        expect(Math.abs(cur.dx - prev.dx), `${id} dx t=${t}`).toBeLessThan(1.2);
        expect(Math.abs(cur.dy - prev.dy), `${id} dy t=${t}`).toBeLessThan(1.2);
        expect(Math.abs(cur.rot - prev.rot), `${id} rot t=${t}`).toBeLessThan(0.05);
        expect(Math.abs(cur.sx - prev.sx), `${id} sx t=${t}`).toBeLessThan(0.02);
        expect(Math.abs(cur.alpha - prev.alpha), `${id} alpha t=${t}`).toBeLessThan(0.05);
        prev = cur;
      }
    }
  });

  it('bob_tilt: periodo 1/hz, amplitud exacta, siempre sobre el suelo, empieza en reposo', () => {
    const p = { amp: 2.5, hz: 5, tilt: 3 };
    expectRest(sample('bob_tilt', 0, p));
    const a = sample('bob_tilt', 0.123, p);
    const b = sample('bob_tilt', 0.123 + 1 / 5, p);
    expect(b.dy).toBeCloseTo(a.dy, 9);
    expect(b.rot).toBeCloseTo(a.rot, 9);
    const dy = maxOver((t) => sample('bob_tilt', t, p).dy, 0, 1);
    expect(dy.max).toBeLessThanOrEqual(1e-12);
    expect(dy.min).toBeCloseTo(-2.5, 3);
    const rot = maxOver((t) => sample('bob_tilt', t, p).rot, 0, 1);
    expect(rot.max).toBeCloseTo(3 * DEG, 3);
    expect(rot.min).toBeCloseTo(-3 * DEG, 3);
  });

  it('lunge: avanza `dist` hacia `dir`, aplasta 0.9/1.1 y vuelve al reposo en la segunda mitad', () => {
    const p = { dist: 6, squash: 0.9, hz: 2, dir: -1 };
    const peak = sample('lunge', 0.125, p); // u = 0.25 → pico del seno
    expect(peak.dx).toBeCloseTo(-6, 6);
    expect(peak.sx).toBeCloseTo(1.1, 6);
    expect(peak.sy).toBeCloseTo(0.9, 6);
    expectRest(sample('lunge', 0.375, p));
  });

  it('breathe y pulse oscilan dentro de su amplitud', () => {
    const b = maxOver((t) => sample('breathe', t, { amp: 0.03, hz: 1 }).sy, 0, 2);
    expect(b.max).toBeCloseTo(1.03, 3);
    expect(b.min).toBeCloseTo(0.97, 3);
    const pu = maxOver((t) => sample('pulse', t, { amp: 0.08, hz: 1.5 }).sx, 0, 2);
    expect(pu.min).toBeCloseTo(1, 6);
    expect(pu.max).toBeCloseTo(1.08, 3);
  });

  it('shake: desplazamiento horizontal acotado por amp', () => {
    const s = maxOver((t) => sample('shake', t, { amp: 1, hz: 14 }).dx, 0, 1);
    expect(s.max).toBeCloseTo(1, 3);
    expect(s.min).toBeCloseTo(-1, 3);
  });

  it('float: eleva `lift` px y flota alrededor de esa altura', () => {
    const f = maxOver((t) => sample('float', t, { lift: 18, amp: 3, hz: 1.2, tilt: 2 }).dy, 0, 2);
    expect(f.min).toBeCloseTo(-21, 2);
    expect(f.max).toBeCloseTo(-15, 2);
  });

  it('peck: solo inclina hacia delante (signo de dir) y hasta `tilt` grados', () => {
    const p = maxOver((t) => sample('peck', t, { tilt: 15, hz: 1.5, dir: 1 }).rot, 0, 2);
    expect(p.min).toBeGreaterThanOrEqual(0);
    expect(p.max).toBeCloseTo(15 * DEG, 3);
  });

  it('topple: vuelca 90°, se desvanece al final y termina a los `dur` segundos', () => {
    const preset = PRESETS.topple;
    const p = resolveParams(preset, { dur: 0.5, angle: 90, fadeStart: 0.6 });
    expectRest(preset.sample(0, p, createPose()));
    const end = preset.sample(0.5, p, createPose());
    expect(end.rot).toBeCloseTo(Math.PI / 2, 9);
    expect(end.alpha).toBeCloseTo(0, 9);
    expect(preset.sample(5, p, createPose())).toEqual(end); // se queda en la pose final
    expect(preset.finished(0.49, p)).toBe(false);
    expect(preset.finished(0.5, p)).toBe(true);
  });

  it('recoil: retrocede contra `dir`; un disparo termina, con `period` se repite', () => {
    const preset = PRESETS.recoil;
    const once = resolveParams(preset, { dist: 8, dur: 0.25, dir: 1 });
    expect(preset.sample(0.125, once, createPose()).dx).toBeCloseTo(-8, 6);
    expect(preset.sample(1, once, createPose()).dx).toBeCloseTo(0, 12);
    expect(preset.finished(0.3, once)).toBe(true);
    const loop = resolveParams(preset, { dist: 8, dur: 0.25, dir: 1, period: 1 });
    expect(preset.finished(10, loop)).toBe(false);
    expect(preset.sample(3.125, loop, createPose()).dx).toBeCloseTo(-8, 6);
  });

  it('los presets periódicos nunca terminan', () => {
    for (const id of ['bob_tilt', 'lunge', 'breathe', 'shake', 'float', 'peck', 'pulse'] as const) {
      expect(PRESETS[id].finished(1e6, resolveParams(PRESETS[id], {}))).toBe(false);
    }
  });
});

const data: AnimationsFile = AnimationsFileSchema.parse(rawContent.animations);
const registry = new AnimationRegistry(data);

describe('animations.json real', () => {
  it('declara las 9 hormigas, los 12 objetos y los cultivos', () => {
    const ids = registry.entityIds();
    expect(ids).toHaveLength(41); // 9 hormigas + 12 objetos + 5 cultivos + fx_semilla + 14 plantas nuevas
    for (const ant of ['obrera', 'soldado', 'cortadora', 'alada', 'excavadora', 'acida', 'puente', 'ladrona', 'reina']) {
      expect(registry.has(ant), ant).toBe(true);
      expect(registry.frameOf(ant)).toBe(`ant/${ant}`);
    }
    expect(registry.frameOf('gallina')).toBe('obj/gallina');
  });

  it('cada parámetro de cada clip existe en los parámetros del preset (detecta erratas)', () => {
    for (const [key, ch] of Object.entries(data.characters)) {
      for (const [clipId, clip] of Object.entries(ch.clips)) {
        if (clip.type !== 'procedural') continue;
        const known = Object.keys(PRESETS[clip.preset].defaults);
        for (const param of Object.keys(clip.params)) {
          expect(known, `${key}.${clipId}.${param}`).toContain(param);
        }
      }
    }
  });

  it('cada entidad crea su controlador y todos sus estados se reproducen sin error', () => {
    for (const id of registry.entityIds()) {
      const c = registry.createController(id, 0.3);
      const sc = data.stateClips[id];
      expect(sc).toBeDefined();
      for (const state of Object.keys(sc?.stateClips ?? {})) {
        c.setState(state);
        for (let i = 0; i < 30; i++) c.update(1 / 60);
        expect(Number.isFinite(c.pose.dx + c.pose.dy + c.pose.rot + c.pose.sx + c.pose.sy + c.pose.alpha), `${id}/${state}`).toBe(true);
      }
    }
  });

  it('las hormigas caminan con su ciclo de fotogramas; la alada vuela y el puente (sin ciclo) usa bob_tilt', () => {
    const obrera = registry.createController('obrera');
    obrera.setState('walking');
    expect(obrera.currentClipId).toBe('walk_frames');
    obrera.setState('changingLane');
    expect(obrera.currentClipId).toBe('walk_frames');
    const alada = registry.createController('alada');
    alada.setState('walking');
    expect(alada.currentClipId).toBe('fly');
    const puente = registry.createController('puente');
    puente.setState('walking');
    expect(puente.currentClipId).toBe('walk');
  });

  it('cada hormiga con ciclo tiene también el ciclo de la versión fiera', () => {
    for (const id of ['obrera', 'soldado', 'cortadora', 'alada', 'excavadora', 'acida', 'ladrona', 'reina']) {
      const c = registry.createController(id);
      c.play('walk_fiero');
      expect(c.currentClipId, id).toBe('walk_fiero');
    }
  });
});

describe('AnimationController', () => {
  const ant = (): AnimationController => registry.createController('obrera', 0);

  it('arranca en el clip fallback y un estado desconocido vuelve a él', () => {
    const c = ant();
    expect(c.currentClipId).toBe('idle');
    c.setState('walking');
    expect(c.currentClipId).toBe('walk_frames');
    c.setState('estado_inventado');
    expect(c.currentClipId).toBe('idle');
  });

  it('repetir el mismo estado no reinicia el clip', () => {
    const c = ant();
    expect(c.setState('walking')).toBe(true);
    for (let i = 0; i < 10; i++) c.update(1 / 60);
    const before = { ...c.pose };
    expect(c.setState('walking')).toBe(false);
    expect(c.update(0)).toEqual(before);
  });

  it('al cambiar de clip la pose se funde en 0.12 s sin saltos', () => {
    const c = ant();
    c.setState('walking');
    for (let i = 0; i < 20; i++) c.update(1 / 60);
    const before = { ...c.pose };
    c.setState('attacking');
    const first = { ...c.update(1 / 600) };
    expect(Math.abs(first.dx - before.dx)).toBeLessThan(0.5);
    expect(Math.abs(first.dy - before.dy)).toBeLessThan(0.5);
    expect(Math.abs(first.rot - before.rot)).toBeLessThan(0.02);
    for (let i = 0; i < 8; i++) c.update(1 / 60); // > 0.12 s: el fundido terminó
    expect(c.currentClipId).toBe('attack');
    expect(c.pose.alpha).toBe(1);
  });

  it('ritmo 0 congela la pose; el ritmo escala el tiempo local', () => {
    const c = ant();
    c.setState('walking');
    c.update(0.05);
    c.setRate(0);
    const frozen = { ...c.update(0.5) };
    expect(c.update(0.5)).toEqual(frozen);
    const fast = ant();
    const slow = ant();
    fast.setState('walking');
    slow.setState('walking');
    fast.setRate(2);
    for (let i = 0; i < 30; i++) {
      fast.update(1 / 60);
      slow.update(2 / 60);
    }
    expect(fast.pose.dy).toBeCloseTo(slow.pose.dy, 9); // mismo tiempo local → misma pose
  });

  it('la muerte es de un solo disparo y avisa al terminar', () => {
    const c = ant();
    c.setState('dying');
    expect(c.finished).toBe(false);
    for (let i = 0; i < 40; i++) c.update(1 / 60);
    expect(c.finished).toBe(true);
    expect(c.pose.alpha).toBeCloseTo(0, 6);
  });

  it('la fase desplaza los presets periódicos para que no vayan al unísono', () => {
    const a = registry.createController('obrera', 0);
    const b = registry.createController('obrera', 0.05);
    a.play('walk'); // el clip procedural (el estado `walking` usa el ciclo de fotogramas)
    b.play('walk');
    for (let i = 0; i < 5; i++) {
      a.update(1 / 60);
      b.update(1 / 60);
    }
    expect(a.pose.dy).not.toBeCloseTo(b.pose.dy, 3);
  });

  describe('clips de fotogramas', () => {
    const framesChar = (frames: unknown, extra: Record<string, unknown> = {}): AnimationController => {
      const custom = AnimationsFileSchema.parse({
        characters: {
          hormiga_x: {
            atlas: 'a',
            frame: 'ant/x',
            facing: 'left',
            clips: {
              idle: { type: 'procedural', preset: 'breathe' },
              walk: { type: 'frames', frames, fps: 10, ...extra },
            },
            fallback: 'idle',
          },
        },
        stateClips: { x: { character: 'hormiga_x', stateClips: { walking: 'walk' } } },
      });
      return new AnimationRegistry(custom).createController('x');
    };
    const names = (c: AnimationController, n: number): string[] => {
      const out: string[] = [];
      for (let i = 0; i < n; i++) {
        c.update(0.1); // un fotograma a 10 fps
        out.push(c.frameName ?? '-');
      }
      return out;
    };

    it('un clip procedural no expone fotograma; uno de fotogramas sí, con la pose neutra', () => {
      const c = framesChar({ prefix: 'w/', start: 0, end: 2 });
      expect(c.frameName).toBeNull();
      expect(c.frameAtlas).toBeNull();
      c.setState('walking');
      c.update(0.01);
      expect(c.frameName).toBe('w/00');
      expect(c.frameAtlas).toBe('a');
      expectRest(c.pose);
    });

    it('el atlas del clip tiene prioridad sobre el del personaje', () => {
      const c = framesChar(['p', 'q'], { atlas: 'otro' });
      c.setState('walking');
      expect(c.frameAtlas).toBe('otro');
    });

    it('recorre los fotogramas en bucle por prefijo con ceros', () => {
      const c = framesChar({ prefix: 'w/', start: 0, end: 2, zeroPad: 2 });
      c.setState('walking');
      expect(names(c, 6)).toEqual(['w/01', 'w/02', 'w/00', 'w/01', 'w/02', 'w/00']);
    });

    it('yoyo va y vuelve sin repetir los extremos', () => {
      const c = framesChar(['a', 'b', 'c'], { yoyo: true });
      c.setState('walking');
      expect(names(c, 6)).toEqual(['b', 'c', 'b', 'a', 'b', 'c']);
    });

    it('repeat finito se detiene en el último fotograma y avisa', () => {
      const c = framesChar(['a', 'b'], { repeat: 0 });
      c.setState('walking');
      expect(c.finished).toBe(false);
      expect(names(c, 5).slice(-1)).toEqual(['b']);
      expect(c.finished).toBe(true);
    });

    it('el ritmo 0 congela el fotograma y el ritmo 2 lo acelera', () => {
      const c = framesChar(['a', 'b', 'c', 'd']);
      c.setState('walking');
      c.setRate(0);
      c.update(5);
      expect(c.frameName).toBe('a');
      c.setRate(2);
      c.update(0.1); // 0.2 s locales → fotograma 2
      expect(c.frameName).toBe('c');
    });
  });

  it('pedir un clip inexistente lanza un error claro', () => {
    expect(() => ant().play('no_existe')).toThrow(/no_existe/);
  });
});

describe('ProceduralAnimator', () => {
  const target = (): PuppetTarget => ({ x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1 });
  const base = () => ({ x: 100, y: 200, scaleX: 0.6, scaleY: 0.6, alpha: 1 });

  it('aplica base + pose al objeto', () => {
    const anim = new ProceduralAnimator();
    const t = target();
    const c = registry.createController('obrera');
    c.setState('attacking');
    anim.attach(t, c, base());
    for (let i = 0; i < 20; i++) anim.update(1 / 60);
    expect(t.x).toBeCloseTo(100 + c.pose.dx, 9);
    expect(t.y).toBeCloseTo(200 + c.pose.dy, 9);
    expect(t.scaleX).toBeCloseTo(0.6 * c.pose.sx, 9);
    expect(t.rotation).toBeCloseTo(c.pose.rot, 9);
  });

  it('mirror invierte el desplazamiento horizontal y el giro', () => {
    const anim = new ProceduralAnimator();
    const a = target();
    const b = target();
    const ca = registry.createController('obrera');
    const cb = registry.createController('obrera');
    ca.setState('stunned');
    cb.setState('stunned');
    anim.attach(a, ca, base());
    const hb = anim.attach(b, cb, base());
    hb.mirror = -1;
    for (let i = 0; i < 15; i++) anim.update(1 / 60);
    expect(b.rotation).toBeCloseTo(-a.rotation, 9);
    expect(b.x - 100).toBeCloseTo(-(a.x - 100), 9);
  });

  it('las vistas inactivas no se tocan y detach las quita', () => {
    const anim = new ProceduralAnimator();
    const t = target();
    const h = anim.attach(t, registry.createController('obrera'), base());
    h.active = false;
    anim.update(0.1);
    expect(t.x).toBe(0);
    h.active = true;
    anim.update(0.1);
    expect(t.x).toBe(100);
    anim.detach(h);
    expect(anim.count).toBe(0);
    t.x = -1;
    anim.update(0.1);
    expect(t.x).toBe(-1);
  });

  it('detach con varias vistas conserva las demás', () => {
    const anim = new ProceduralAnimator();
    const hs = [0, 1, 2].map(() => anim.attach(target(), registry.createController('obrera'), base()));
    anim.detach(hs[0] as (typeof hs)[number]);
    expect(anim.count).toBe(2);
    anim.detach(hs[2] as (typeof hs)[number]);
    anim.detach(hs[1] as (typeof hs)[number]);
    expect(anim.count).toBe(0);
  });

  it('rendimiento: 200 hormigas animadas por frame caben holgadamente en 16 ms', () => {
    const anim = new ProceduralAnimator();
    for (let i = 0; i < 200; i++) {
      const c = registry.createController('obrera', i * 0.01);
      c.setState('walking');
      anim.attach(target(), c, base());
    }
    for (let i = 0; i < 30; i++) anim.update(1 / 60); // calentamiento
    const start = performance.now();
    for (let i = 0; i < 300; i++) anim.update(1 / 60);
    const perFrame = (performance.now() - start) / 300;
    expect(perFrame).toBeLessThan(2);
  });
});
