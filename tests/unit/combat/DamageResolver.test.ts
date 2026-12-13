import { describe, expect, it } from 'vitest';
import { DamageResolver, type DamagePacket } from '../../../src/engine/combat';
import { World, type EntityId, type Layer } from '../../../src/engine/world';

interface Setup {
  hp?: number;
  layer?: Layer;
  armor?: { flat?: number; resist?: Record<string, number>; vulnerability?: Record<string, number> };
  shield?: { directional: 'frontal' | 'none'; hp: number };
}

function target(world: World, o: Setup = {}): EntityId {
  const id = world.create();
  const hp = o.hp ?? 100;
  world.add(id, 'health', { hp, max: 100 });
  world.add(id, 'lanePos', { lane: 0, x: 3, layer: o.layer ?? 'ground' });
  if (o.armor) world.add(id, 'armor', { flat: o.armor.flat ?? 0, resist: o.armor.resist ?? {}, vulnerability: o.armor.vulnerability ?? {} });
  if (o.shield) world.add(id, 'shield', o.shield);
  return id;
}

const packet = (t: EntityId, p: Partial<DamagePacket> = {}): DamagePacket => ({
  source: 'env', target: t, amount: 10, type: 'physical', delivery: 'melee', canHitAir: false, canHitUnder: false, ...p,
});

function hit(setup: Setup, p: Partial<DamagePacket> = {}): { hp: number; outcome: string; killed: boolean; dealt: number } {
  const world = new World();
  const t = target(world, setup);
  const resolver = new DamageResolver();
  resolver.enqueue(packet(t, p));
  const [r] = resolver.resolveAll(world);
  return { hp: world.get(t, 'health')?.hp ?? NaN, outcome: r?.outcome ?? 'none', killed: r?.killed ?? false, dealt: r?.dealt ?? 0 };
}

describe('DamageResolver: orden de resolución', () => {
  it('golpe simple resta vida', () => {
    expect(hit({})).toMatchObject({ hp: 90, outcome: 'damaged', dealt: 10 });
  });

  it('capa aérea: solo si canHitAir', () => {
    expect(hit({ layer: 'air' })).toMatchObject({ outcome: 'untouchable', hp: 100 });
    expect(hit({ layer: 'air' }, { canHitAir: true })).toMatchObject({ outcome: 'damaged', hp: 90 });
  });

  it('capa enterrada: solo si canHitUnder', () => {
    expect(hit({ layer: 'under' })).toMatchObject({ outcome: 'untouchable' });
    expect(hit({ layer: 'under' }, { canHitUnder: true })).toMatchObject({ outcome: 'damaged' });
  });

  it('escudo frontal bloquea frontal y melee, pero no el arco', () => {
    const shield = { directional: 'frontal' as const, hp: 0 };
    expect(hit({ shield }, { delivery: 'frontal' })).toMatchObject({ outcome: 'blocked', hp: 100 });
    expect(hit({ shield }, { delivery: 'melee' })).toMatchObject({ outcome: 'blocked', hp: 100 });
    expect(hit({ shield }, { delivery: 'arc' })).toMatchObject({ outcome: 'damaged', hp: 90 });
  });

  it('armadura plana resta, con mínimo de 1 de daño', () => {
    expect(hit({ armor: { flat: 4 } })).toMatchObject({ hp: 94 });
    expect(hit({ armor: { flat: 50 } })).toMatchObject({ hp: 99, dealt: 1 });
  });

  it('el daño puro ignora la armadura plana', () => {
    expect(hit({ armor: { flat: 8 } }, { type: 'pure' })).toMatchObject({ hp: 90 });
  });

  it('vulnerabilidad y resistencia multiplican antes de la armadura', () => {
    expect(hit({ armor: { vulnerability: { acid: 3 } } }, { type: 'acid' })).toMatchObject({ hp: 70 });
    expect(hit({ armor: { resist: { fire: 0.5 } } }, { type: 'fire' })).toMatchObject({ hp: 95 });
    // (10 × 3) − 4 de plana = 26
    expect(hit({ armor: { flat: 4, vulnerability: { acid: 3 } } }, { type: 'acid' })).toMatchObject({ hp: 74 });
  });

  it('el escudo HP absorbe antes que la vida', () => {
    const world = new World();
    const t = target(world, { shield: { directional: 'none', hp: 6 } });
    const resolver = new DamageResolver();
    resolver.enqueue(packet(t));
    resolver.resolveAll(world);
    expect(world.get(t, 'shield')?.hp).toBe(0);
    expect(world.get(t, 'health')?.hp).toBe(96);
  });

  it('curar no pasa del máximo', () => {
    expect(hit({ hp: 95 }, { type: 'heal', amount: 50 })).toMatchObject({ hp: 100, outcome: 'healed', dealt: 5 });
  });

  it('vida ≤ 0 marca muerte; un cadáver no recibe más golpes', () => {
    const world = new World();
    const t = target(world, { hp: 5 });
    const resolver = new DamageResolver();
    resolver.enqueue(packet(t));
    resolver.enqueue(packet(t));
    const [a, b] = resolver.resolveAll(world);
    expect(a).toMatchObject({ outcome: 'damaged', killed: true, dealt: 5 });
    expect(b?.outcome).toBe('missing');
  });

  it('un objetivo inexistente es «missing», sin lanzar', () => {
    const world = new World();
    const resolver = new DamageResolver();
    resolver.enqueue(packet(world.create()));
    expect(resolver.resolveAll(world)[0]?.outcome).toBe('missing');
  });
});
