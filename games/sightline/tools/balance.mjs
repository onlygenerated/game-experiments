// Win rates of fixed hero plans, per build, against the AI (from the default start). Usage: node tools/balance.mjs [seeds]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), BASE = require('../src/rules.js');
const N = +process.argv[2] || 1000;
const fill = (...kinds) => (s) => { for (let i = 0; ; i++) if (!E.addAction(s, { type: kinds[Math.min(i, kinds.length - 1)] })) break; };
const plans = {
  'all shots': fill('shot'),
  'all beam': fill('beam'),
  'mixed (beam, then shots)': fill('beam', 'shot'),
  'mixed (shot, beam, then shots)': (s) => { E.addAction(s, { type: 'shot' }); fill('beam', 'shot')(s); },
};
for (const build of Object.keys(BASE.builds)) {
  const st = BASE.builds[build], c = (t) => E.cost(Object.assign({}, BASE, { hero: Object.assign({}, BASE.hero, st) }), 'hero', t);
  console.log(`${st.name} (dex ${st.dex}, int ${st.int}; move ${c('move')}, shot ${c('shot')}, beam ${c('beam')})`);
  for (const [name, make] of Object.entries(plans)) {
    let wins = 0, losses = 0, capped = 0, rounds = 0;
    for (let seed = 1; seed <= N; seed++) {
      let s = E.newGame(BASE, seed, build); E.startPlanning(s);
      let r = 0;
      for (; s.phase === 'plan' && r < 40; r++) { make(s); s = E.resolveRound(s).state; }
      rounds += r;
      if (s.phase === 'won') wins++; else if (s.phase === 'lost') losses++; else capped++;
    }
    console.log(`  ${name}: won ${(100 * wins / N).toFixed(1)}%  lost ${(100 * losses / N).toFixed(1)}%  unfinished ${capped}  avg rounds ${(rounds / N).toFixed(1)}`);
  }
}
