import type { SimContext } from './SimContext';

/** FNV-1a de 32 bits sobre una cadena (suficiente para comparar estados en pruebas; no es criptográfico). */
function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Hash determinista del estado de la partida: tick, hormigas (por id) y campo de feromonas. */
export function stateHash(ctx: SimContext): string {
  const { world, field, clock } = ctx;
  const parts: string[] = [`t${clock.tick}`];
  const ids = world.query('kind').sort((a, b) => a - b);
  for (const id of ids) {
    const kind = world.get(id, 'kind');
    const pos = world.get(id, 'lanePos');
    const mover = world.get(id, 'mover');
    const ai = world.get(id, 'ai');
    parts.push(
      [id, kind?.defId, pos?.lane, pos?.x.toFixed(9), mover?.laneVisual.toFixed(9), mover?.changing ? 1 : 0, ai?.state, world.get(id, 'health')?.hp].join(','),
    );
  }
  for (const id of world.query('defense').sort((a, b) => a - b)) {
    const cell = world.get(id, 'cell');
    const health = world.get(id, 'health');
    const producer = world.get(id, 'producer');
    parts.push(['d', id, world.get(id, 'kind')?.defId, cell?.row, cell?.col, health?.hp, producer?.acc.toFixed(6)].join(','));
  }
  parts.push(`g${ctx.wallet.grains}`, `r${ctx.rules.hp},${ctx.waves?.progress().index ?? -1}`, ctx.abilities.snapshot().map((a) => `${a.id}:${a.remaining.toFixed(4)}:${a.active.toFixed(4)}`).join(','));
  parts.push(Array.from(field.snapshot(), (v) => v.toFixed(7)).join(','));
  return fnv1a(parts.join('|'));
}
