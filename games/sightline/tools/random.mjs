// Win rate of the computer-played squad in random battles (newRandomGame): overall and by heroes vs monsters.
// Usage: node tools/random.mjs [seeds] [json merged over the rules]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), BASE = require('../src/rules.js');
const N = +process.argv[2] || 1000;
const merge = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k], b[k]); else a[k] = b[k]; } };
if (process.argv[3]) merge(BASE, JSON.parse(process.argv[3]));
const cells = {}, widths = {}, builds = {};
let wins = 0, rounds = 0;
for (let seed = 1; seed <= N; seed++) {
  let s = E.newRandomGame(BASE, seed);
  const key = `${s.random.heroes}v${s.random.monsters}`, w = 2 * s.random.radius + 1;
  for (let r = 0; s.phase === 'plan' && r < 40; r++) { E.planSide(s, 'hero'); s = E.resolveRound(s).state; }
  const won = s.phase === 'won';
  (cells[key] = cells[key] || { n: 0, w: 0 }).n++; cells[key].w += won;
  (widths[w] = widths[w] || { n: 0, w: 0 }).n++; widths[w].w += won;
  wins += won; rounds += s.round;
}
const pct = (c) => (100 * c.w / c.n).toFixed(1).padStart(5) + '%  (' + c.n + ' battles)';
console.log(`Computer-played heroes win ${(100 * wins / N).toFixed(1)}% of ${N} random battles (average ${(rounds / N).toFixed(1)} rounds)`);
console.log('By heroes v monsters:');
for (const k of Object.keys(cells).sort()) console.log('  ' + k + '  ' + pct(cells[k]));
console.log('By room width (hexes across):');
for (const k of Object.keys(widths).sort()) console.log('  ' + k + '  ' + pct(widths[k]));
