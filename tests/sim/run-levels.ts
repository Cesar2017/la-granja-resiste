import { playLevel } from './bot';

/** Herramienta de equilibrado: `npx tsx tests/sim/run-levels.ts [nivel...]` imprime el resultado del bot por nivel y semilla. */
const ids = process.argv.slice(2);
const levels = ids.length > 0 ? ids : ['huerto_manana', 'maizal_mediodia', 'tarde_lluvia', 'establo_noche', 'frente_nido'];
for (const levelId of levels) {
  for (const seed of [1, 2, 3]) {
    const run = playLevel({ seed, levelId, maxSeconds: 900 });
    const r = run.result;
    if (!r) for (const a of run.session.snapshot().ants) console.log('   ', a.typeId, a.state, 'lane', a.lane, 'x', a.x.toFixed(2), a.layer);
    console.log(`${levelId} seed=${seed} ${r?.outcome ?? 'sin resultado'} ${run.seconds.toFixed(0)}s granero=${r?.granaryHp ?? '-'}/${r?.granaryMax ?? '-'} derrotadas=${r?.antsDefeated ?? '-'}`);
  }
}
