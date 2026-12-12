// Win rates of fixed hero plans against the AI (from the default start). Usage: node tools/balance.mjs [seeds]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), BASE = require('../src/rules.js');
const N = +process.argv[2] || 500;
const plans = {
  'all shots (6 shots)': () => Array(6).fill({ type: 'shot' }),
  'all beam (2 beams)': () => Array(2).fill({ type: 'beam' }),
  'move + 4 shots (sidestep each round)': (round) => [{ type: 'move', dir: round % 2 ? 0 : 3 }, ...Array(4).fill({ type: 'shot' })],
};
for (const [name, make] of Object.entries(plans)) {
  let wins = 0, losses = 0, capped = 0, rounds = 0;
  for (let seed = 1; seed <= N; seed++) {
    let s = E.newGame(BASE, seed); E.startPlanning(s);
    let r = 0;
    for (; s.phase === 'plan' && r < 40; r++) { make(r).forEach((a) => E.addAction(s, a)); s = E.resolveRound(s).state; }
    rounds += r;
    if (s.phase === 'won') wins++; else if (s.phase === 'lost') losses++; else capped++;
  }
  console.log(`${name}: won ${(100 * wins / N).toFixed(1)}%  lost ${(100 * losses / N).toFixed(1)}%  unfinished ${capped}  avg rounds ${(rounds / N).toFixed(1)}`);
}
