import { playLevel, type SkillName } from '../sim/bot';
const [levelId = 'frente_nido', skill = 'medio', n = '20'] = process.argv.slice(2);
const buckets: Record<string, number> = {};
for (let seed = 1; seed <= Number(n); seed++) {
  const run = playLevel({ seed, levelId, skill: skill as SkillName, maxSeconds: 900 });
  const r = run.result;
  const key = r?.outcome === 'won' ? 'won' : `lost@${Math.floor(run.seconds / 30) * 30}s`;
  buckets[key] = (buckets[key] ?? 0) + 1;
}
console.log(levelId, JSON.stringify(buckets));
