import { describe, expect, it, vi } from 'vitest';
import { Logger } from '../../../src/engine/core/Logger';
import { MemoryStorageAdapter, SettingsStore, mergeDefaults, type StorageAdapter } from '../../../src/engine/save';
import { DEFAULT_SETTINGS, SETTINGS_KEY, SettingsSchema, type Settings } from '../../../src/game/settings';

const quiet = new Logger('error', () => {});
const make = (adapter: StorageAdapter = new MemoryStorageAdapter()) => new SettingsStore<Settings>(adapter, SETTINGS_KEY, SettingsSchema, DEFAULT_SETTINGS, quiet);
const withMaster = (v: number): Settings => ({ ...DEFAULT_SETTINGS, audio: { ...DEFAULT_SETTINGS.audio, master: v } });

describe('SettingsStore', () => {
  it('sin guardado devuelve los valores por defecto', async () => {
    expect(await make().load()).toEqual(DEFAULT_SETTINGS);
  });

  it('guardar y cargar da lo mismo, también con otra instancia (recargar la página)', async () => {
    const adapter = new MemoryStorageAdapter();
    await make(adapter).save(withMaster(0.3));
    expect((await make(adapter).load()).audio.master).toBe(0.3);
  });

  it('un guardado antiguo sin campos nuevos se completa con los valores por defecto', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.set(SETTINGS_KEY, JSON.stringify({ version: 1, audio: { master: 0.1 } }));
    const loaded = await make(adapter).load();
    expect(loaded.audio).toEqual({ ...DEFAULT_SETTINGS.audio, master: 0.1 });
    expect(loaded.accessibility).toEqual(DEFAULT_SETTINGS.accessibility);
  });

  it('JSON corrupto → recupera la copia de seguridad', async () => {
    const adapter = new MemoryStorageAdapter();
    const store = make(adapter);
    await store.save(withMaster(0.2));
    await store.save(withMaster(0.9)); // la anterior (0.2) pasa a :bak
    await adapter.set(SETTINGS_KEY, '{esto no es json');
    expect((await make(adapter).load()).audio.master).toBe(0.2);
  });

  it('principal y copia corruptos → valores por defecto, sin lanzar', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.set(SETTINGS_KEY, 'basura');
    await adapter.set(`${SETTINGS_KEY}:bak`, '[1,2');
    expect(await make(adapter).load()).toEqual(DEFAULT_SETTINGS);
  });

  it('valores fuera de rango o campos desconocidos se rechazan y se usan los de seguridad', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.set(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, audio: { master: 5, music: 0.5, sfx: 0.5 } }));
    expect(await make(adapter).load()).toEqual(DEFAULT_SETTINGS);
    await adapter.set(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, hacker: true }));
    expect(await make(adapter).load()).toEqual(DEFAULT_SETTINGS);
  });

  it('save rechaza ajustes inválidos y no escribe nada', async () => {
    const adapter = new MemoryStorageAdapter();
    const store = make(adapter);
    await expect(store.save(withMaster(2))).rejects.toThrow(/inválidos/);
    expect(await adapter.get(SETTINGS_KEY)).toBeNull();
  });

  it('el primer guardado no crea copia; el segundo guarda el anterior en :bak', async () => {
    const adapter = new MemoryStorageAdapter();
    const store = make(adapter);
    await store.save(withMaster(0.4));
    expect(await adapter.get(`${SETTINGS_KEY}:bak`)).toBeNull();
    await store.save(withMaster(0.6));
    expect(JSON.parse((await adapter.get(`${SETTINGS_KEY}:bak`)) ?? '{}').audio.master).toBe(0.4);
  });

  it('verifica leyendo de vuelta: un almacén que no persiste hace fallar el guardado', async () => {
    const lossy: StorageAdapter = { get: () => Promise.resolve(null), set: () => Promise.resolve(), remove: () => Promise.resolve() };
    await expect(make(lossy).save(DEFAULT_SETTINGS)).rejects.toThrow(/verificación/);
  });

  it('un almacén que lanza (cuota llena) da un error controlado y no cambia el valor actual', async () => {
    const full: StorageAdapter = { get: () => Promise.resolve(null), set: () => Promise.reject(new Error('QuotaExceeded')), remove: () => Promise.resolve() };
    const store = make(full);
    await expect(store.save(withMaster(0.1))).rejects.toThrow(/No se pudieron guardar/);
    expect(store.current).toEqual(DEFAULT_SETTINGS);
  });

  it('load no lanza aunque el almacén falle al leer', async () => {
    const broken: StorageAdapter = { get: () => Promise.reject(new Error('SecurityError')), set: () => Promise.resolve(), remove: () => Promise.resolve() };
    expect(await make(broken).load()).toEqual(DEFAULT_SETTINGS);
  });

  it('current refleja lo último cargado o guardado', async () => {
    const store = make();
    expect(store.current).toEqual(DEFAULT_SETTINGS);
    await store.save(withMaster(0.5));
    expect(store.current.audio.master).toBe(0.5);
  });

  it('registra un aviso con el logger cuando descarta un guardado', async () => {
    const sink = vi.fn();
    const adapter = new MemoryStorageAdapter();
    await adapter.set(SETTINGS_KEY, 'basura');
    await new SettingsStore<Settings>(adapter, SETTINGS_KEY, SettingsSchema, DEFAULT_SETTINGS, new Logger('warn', sink)).load();
    expect(sink).toHaveBeenCalled();
  });
});

describe('mergeDefaults', () => {
  it('fusiona objetos en profundidad y reemplaza arrays y valores simples', () => {
    expect(mergeDefaults({ a: { x: 1, y: 2 }, l: [1, 2], z: 0 }, { a: { x: 9 }, l: [3] })).toEqual({ a: { x: 9, y: 2 }, l: [3], z: 0 });
  });

  it('si el valor guardado no es un objeto, gana el guardado (y la validación lo rechazará)', () => {
    expect(mergeDefaults({ a: 1 }, 'texto')).toBe('texto');
    expect(mergeDefaults({ a: 1 }, null)).toBeNull();
  });
});
