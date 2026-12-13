import { writeFileSync } from 'node:fs';
import { playLevel, type SkillName } from '../sim/bot';

/**
 * Balance por lotes: `npx tsx tests/balance/run-balance.ts [--games N] [--skill medio] [--difficulty normal] [--out ruta] [nivel...]`.
 * Juega N partidas por nivel con semillas 1..N y resume la tasa de victoria, la duración y el granero restante.
 */
const args = process.argv.slice(2);
const flag = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const games = Number(flag('games', '100'));
const skill = flag('skill', 'medio') as SkillName;
const difficulty = flag('difficulty', 'normal');
const out = flag('out', '');
const flagValues = new Set(['--games', '--skill', '--difficulty', '--out']);
const ids = args.filter((a, i) => !a.startsWith('--') && !flagValues.has(args[i - 1] ?? ''));
const levels = ids.length > 0 ? ids : ['huerto_manana', 'maizal_mediodia', 'tarde_lluvia', 'establo_noche', 'frente_nido'];

const rows: string[] = [];
for (const levelId of levels) {
  let won = 0;
  let seconds = 0;
  let granary = 0;
  for (let seed = 1; seed <= games; seed++) {
    const run = playLevel({ seed, levelId, skill, difficulty, maxSeconds: 900 });
    if (run.result?.outcome === 'won') {
      won++;
      seconds += run.seconds;
      granary += run.result.granaryHp / run.result.granaryMax;
    }
  }
  const row = `| ${levelId} | ${skill} | ${difficulty} | ${games} | ${((100 * won) / games).toFixed(1)} % | ${won ? (seconds / won).toFixed(0) : '-'} s | ${won ? ((100 * granary) / won).toFixed(0) : '-'} % |`;
  console.log(row);
  rows.push(row);
}
if (out) writeFileSync(out, rows.join('\n') + '\n', 'utf8');
