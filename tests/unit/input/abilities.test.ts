import { describe, expect, it } from 'vitest';
import type { Targeting } from '../../../src/engine/abilities';
import type { CellCoord } from '../../../src/engine/grid/Grid';
import type { AbilityTarget } from '../../../src/game/abilities/effects';
import { AbilityController, slotOfAbilityControl } from '../../../src/game/input/AbilityController';
import { CONTEXTS, registerAbilityHandlers, registerGameplayHandlers, registerPlacementHandlers } from '../../../src/game/input/farm-actions';
import { PlacementController } from '../../../src/game/input/PlacementController';
import type { GameCommand } from '../../../src/game/session/commands';
import { key, label, mouse, realInput } from './helpers';

const TARGETING: Record<string, Targeting> = { lluvia: 'none', perro_pastor: 'lane', mano_abuela: 'defense_then_cell' };
const cellAt = (x: number, y: number): CellCoord | null => (x < 0 || x >= 900 || y < 0 || y >= 500 ? null : { row: Math.floor(y / 100), col: Math.floor(x / 100) });

function setup(opts: { cooling?: string[]; defenses?: CellCoord[]; invalidTo?: CellCoord } = {}) {
  const s = realInput();
  s.stack.reset([CONTEXTS.gameplay]);
  const sent: GameCommand[] = [];
  const placement = new PlacementController({
    stack: s.stack,
    slots: ['molino_viento', 'fardo_paja'],
    rows: 5,
    cols: 9,
    canPlace: () => ({ ok: true }),
    hasDefenseAt: (c) => (opts.defenses ?? []).some((d) => d.row === c.row && d.col === c.col),
    send: (cmd) => sent.push(cmd),
  });
  const abilities = new AbilityController({
    stack: s.stack,
    slots: ['lluvia', 'perro_pastor', 'mano_abuela'],
    targetingOf: (id) => TARGETING[id],
    canCast: (id: string, target?: AbilityTarget) => {
      if (opts.cooling?.includes(id)) return { ok: false, reason: 'cooldown' };
      if (id === 'mano_abuela' && target?.to && opts.invalidTo && target.to.row === opts.invalidTo.row && target.to.col === opts.invalidTo.col) return { ok: false, reason: 'invalid_target' };
      return { ok: true };
    },
    hasDefenseAt: (c) => (opts.defenses ?? []).some((d) => d.row === c.row && d.col === c.col),
    send: (cmd) => sent.push(cmd),
    onBegin: () => placement.cancel(),
  });
  const selectCell = (c: CellCoord | null): void => placement.inspect(c);
  registerGameplayHandlers(s.dispatcher, { cellAt, selectCell, pause: () => undefined });
  registerPlacementHandlers(s.dispatcher, placement, { cellAt, selectCell });
  registerAbilityHandlers(s.dispatcher, abilities, placement, { cellAt });
  return { ...s, abilities, placement, sent };
}

describe('slotOfAbilityControl', () => {
  it('Q W E R T Y son las ranuras 1 a 6', () => {
    expect(['Key:KeyQ', 'Key:KeyW', 'Key:KeyE', 'Key:KeyR', 'Key:KeyT', 'Key:KeyY'].map(slotOfAbilityControl)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(slotOfAbilityControl('Key:KeyA')).toBeNull();
    expect(slotOfAbilityControl('Key:Digit1')).toBeNull();
  });
});

describe('poder sin objetivo (lluvia)', () => {
  it('la tecla Q lo lanza de inmediato, sin entrar en selección', () => {
    const s = setup();
    s.send(key('KeyQ', 1));
    s.pump();
    expect(s.sent).toEqual([{ type: 'castAbility', abilityId: 'lluvia' }]);
    expect(s.stack.ids).toEqual(['Gameplay']);
  });

  it('en espera no envía nada y deja el motivo', () => {
    const s = setup({ cooling: ['lluvia'] });
    s.abilities.choose('lluvia');
    expect(s.sent).toEqual([]);
    expect(s.abilities.current.rejection).toMatchObject({ abilityId: 'lluvia', reason: 'cooldown' });
  });
});

describe('perro pastor: elegir carril', () => {
  it('W apila AbilitySelection; el clic se reinterpreta como ABILITY_TARGET y lanza al carril de la casilla', () => {
    const s = setup();
    s.send(key('KeyW', 1));
    s.pump();
    expect(s.abilities.current.selecting).toMatchObject({ abilityId: 'perro_pastor', stage: 'lane' });
    expect(s.stack.ids).toEqual(['Gameplay', 'AbilitySelection']);
    s.send(mouse('Left', 1, 450, 350));
    const events = s.pump();
    expect(events.map(label)).toContain('AbilitySelection/ABILITY_TARGET:started');
    expect(events.map(label)).not.toContain('Gameplay/SELECT:started');
    expect(s.sent).toEqual([{ type: 'castAbility', abilityId: 'perro_pastor', target: { lane: 3 } }]);
    expect(s.stack.ids).toEqual(['Gameplay']);
  });

  it('Esc y clic derecho cancelan sin pausar', () => {
    const s = setup();
    s.abilities.choose('perro_pastor');
    s.send(mouse('Right', 1, 450, 350));
    s.pump();
    expect(s.abilities.current.selecting).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay']);
    s.abilities.choose('perro_pastor');
    s.send(key('Escape', 1));
    s.pump();
    expect(s.abilities.current.selecting).toBeNull();
    expect(s.sent).toEqual([]);
  });

  it('elegir el mismo poder otra vez lo cancela', () => {
    const s = setup();
    s.abilities.choose('perro_pastor');
    s.abilities.choose('perro_pastor');
    expect(s.abilities.current.selecting).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay']);
  });

  it('en espera no entra en selección', () => {
    const s = setup({ cooling: ['perro_pastor'] });
    s.abilities.choose('perro_pastor');
    expect(s.abilities.current.selecting).toBeNull();
    expect(s.abilities.current.rejection?.reason).toBe('cooldown');
    expect(s.stack.ids).toEqual(['Gameplay']);
  });

  it('con teclado: flechas y Enter eligen el carril del cursor', () => {
    const s = setup();
    s.abilities.choose('perro_pastor');
    s.send(key('ArrowDown', 1), key('ArrowDown', 0));
    s.pump(); // el primer toque solo muestra el cursor en el centro (fila 2)
    s.send(key('ArrowDown', 1), key('ArrowDown', 0));
    s.pump();
    s.send(key('Enter', 1));
    s.pump();
    expect(s.sent).toEqual([{ type: 'castAbility', abilityId: 'perro_pastor', target: { lane: 3 } }]);
  });
});

describe('mano de la abuela: objeto y destino', () => {
  const defenses = [{ row: 2, col: 4 }];

  it('primero el objeto, después la casilla: un solo comando con ambos', () => {
    const s = setup({ defenses });
    s.abilities.choose('mano_abuela');
    s.send(mouse('Left', 1, 450, 250), mouse('Left', 0, 450, 250));
    s.pump();
    expect(s.abilities.current.selecting).toMatchObject({ stage: 'to', from: { row: 2, col: 4 } });
    s.send(mouse('Left', 1, 150, 50), mouse('Left', 0, 150, 50));
    s.pump();
    expect(s.sent).toEqual([{ type: 'castAbility', abilityId: 'mano_abuela', target: { cell: { row: 2, col: 4 }, to: { row: 0, col: 1 } } }]);
    expect(s.abilities.current.selecting).toBeNull();
  });

  it('una casilla sin objeto no vale como origen y sigue pidiéndolo', () => {
    const s = setup({ defenses });
    s.abilities.choose('mano_abuela');
    s.abilities.pick({ row: 0, col: 0 });
    expect(s.abilities.current.selecting?.stage).toBe('from');
    expect(s.abilities.current.rejection?.reason).toBe('invalid_target');
  });

  it('un destino inválido no cierra la selección', () => {
    const s = setup({ defenses, invalidTo: { row: 1, col: 1 } });
    s.abilities.choose('mano_abuela');
    s.abilities.pick({ row: 2, col: 4 });
    s.abilities.pick({ row: 1, col: 1 });
    expect(s.sent).toEqual([]);
    expect(s.abilities.current.selecting?.stage).toBe('to');
    expect(s.abilities.current.rejection?.reason).toBe('invalid_target');
  });
});

describe('convivencia con la colocación', () => {
  it('apuntar un poder suelta el objeto que se estaba colocando', () => {
    const s = setup();
    s.placement.choose('fardo_paja');
    s.abilities.choose('perro_pastor');
    expect(s.placement.current.placing).toBeNull();
    expect(s.stack.ids).toEqual(['Gameplay', 'AbilitySelection']);
  });

  it('elegir un objeto con un número mientras se apunta suelta el poder', () => {
    const s = setup();
    s.abilities.choose('perro_pastor');
    s.send(key('Digit2', 1));
    s.pump();
    expect(s.abilities.current.selecting).toBeNull();
    expect(s.placement.current.placing).toBe('fardo_paja');
    expect(s.stack.ids).toEqual(['Gameplay', 'ObjectPlacement']);
  });

  it('con un objeto elegido, Q lanza el poder (el contexto de colocación lo acepta)', () => {
    const s = setup();
    s.placement.choose('fardo_paja');
    s.send(key('KeyQ', 1));
    s.pump();
    expect(s.sent).toEqual([{ type: 'castAbility', abilityId: 'lluvia' }]);
  });
});
