import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Logger } from '../../../src/engine/core/Logger';
import { MemoryStorageAdapter, SettingsStore, canonicalJson, checksum, migrate, type Migration } from '../../../src/engine/save';

const quiet = new Logger('error', () => {});

// Un esquema de ejemplo que evolucionó: v1 {volume} → v2 {audio:{volume}} → v3 {audio:{volume}, lang}.
const V3 = z.strictObject({ version: z.literal(3), audio: z.strictObject({ volume: z.number() }), lang: z.string() });
type Data = z.infer<typeof V3>;
const DEFAULTS: Data = { version: 3, audio: { volume: 0.5 }, lang: 'es' };
const STEPS: Migration[] = [
  { from: 1, migrate: (d) => ({ version: 2, audio: { volume: d['volume'] } }) },
  { from: 2, migrate: (d) => ({ ...d, lang: 'es' }) },
];
const make = (a: MemoryStorageAdapter) => new SettingsStore<Data>(a, 'k', V3, DEFAULTS, quiet, { version: 3, migrations: STEPS });

describe('migrate', () => {
  it('encadena v1→v2→v3 y marca migrated', () => {
    const r = migrate({ version: 1, volume: 0.2 }, STEPS, 3);
    expect(r).toEqual({ ok: true, migrated: true, data: { version: 3, audio: { volume: 0.2 }, lang: 'es' } });
  });
  it('una versión al día no cambia', () => {
    const d = { version: 3, audio: { volume: 1 }, lang: 'en' };
    expect(migrate(d, STEPS, 3)).toEqual({ ok: true, migrated: false, data: d });
  });
  it('rechaza sin versión, versión futura y pasos que faltan', () => {
    expect(migrate({}, STEPS, 3)).toEqual({ ok: false, reason: 'no_version' });
    expect(migrate({ version: 4 }, STEPS, 3)).toEqual({ ok: false, reason: 'newer' });
    expect(migrate({ version: 1 }, [], 3)).toEqual({ ok: false, reason: 'gap' });
  });
  it('no modifica el objeto original', () => {
    const raw = { version: 1, volume: 0.9 };
    migrate(raw, STEPS, 3);
    expect(raw).toEqual({ version: 1, volume: 0.9 });
  });
});

describe('checksum y JSON canónico', () => {
  it('el orden de las claves no cambia el texto canónico', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, { z: 1, y: 2 }] } })).toBe(canonicalJson({ a: { c: [3, { y: 2, z: 1 }], d: 2 }, b: 1 }));
  });
  it('un cambio mínimo cambia la suma', () => {
    expect(checksum('hola')).not.toBe(checksum('holA'));
    expect(checksum('hola')).toHaveLength(8);
  });
});

describe('SettingsStore con migraciones y suma de control', () => {
  it('un guardado v1 se migra al cargar y queda en v3 al guardar', async () => {
    const a = new MemoryStorageAdapter();
    await a.set('k', JSON.stringify({ version: 1, volume: 0.7 }));
    const s = make(a);
    expect((await s.load()).audio.volume).toBe(0.7);
    expect(s.loadStatus).toBe('migrated');
    await s.save(s.current);
    expect(JSON.parse((await a.get('k')) ?? '{}').version).toBe(3);
  });

  it('un guardado de una versión posterior no se pisa: se conserva en :corrupt y se usan los valores por defecto', async () => {
    const a = new MemoryStorageAdapter();
    const future = JSON.stringify({ version: 9, algo: 'nuevo' });
    await a.set('k', future);
    const s = make(a);
    expect(await s.load()).toEqual(DEFAULTS);
    expect(s.loadStatus).toBe('reset');
    expect(await a.get('k:corrupt')).toBe(future);
  });

  it('guarda una suma de control; si el texto se altera, se rechaza y se recupera la copia', async () => {
    const a = new MemoryStorageAdapter();
    const s = make(a);
    await s.save({ ...DEFAULTS, lang: 'en' });
    await s.save({ ...DEFAULTS, lang: 'fr' });
    const raw = (await a.get('k')) ?? '';
    expect(JSON.parse(raw)._sum).toMatch(/^[0-9a-f]{8}$/);
    await a.set('k', raw.replace('"fr"', '"xx"')); // editado a mano: la suma ya no cuadra
    const again = make(a);
    expect((await again.load()).lang).toBe('en');
    expect(again.loadStatus).toBe('backup');
    expect(await a.get('k:corrupt')).toContain('"xx"');
  });

  it('un guardado sin suma (anterior a la Fase 12) se acepta', async () => {
    const a = new MemoryStorageAdapter();
    await a.set('k', JSON.stringify(DEFAULTS));
    const s = make(a);
    expect(await s.load()).toEqual(DEFAULTS);
    expect(s.loadStatus).toBe('ok');
  });

  it('estados de carga: default sin guardado y reset con todo roto', async () => {
    const a = new MemoryStorageAdapter();
    const s = make(a);
    await s.load();
    expect(s.loadStatus).toBe('default');
    await a.set('k', '{roto');
    const r = make(a);
    await r.load();
    expect(r.loadStatus).toBe('reset');
  });
});
