// Win rate of the computer-played squad in classic simultaneous mode: the default fights (fixed squads) and random battles.
// Usage: node tools/classic.mjs [seeds] [json merged over the rules]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), BASE = require('../src/rules.js');
const N = +process.argv[2] || 1000;
const merge = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k], b[k]); else a[k] = b[k]; } };
if (process.argv[3]) merge(BASE, JSON.parse(process.argv[3]));
const play = (s) => { for (let r = 0; s.phase === 'plan' && r < 60; r++) { E.planSide(s, 'hero'); s = E.resolveRound(s).state; } return s; };
const pct = (c) => (100 * c.w / c.n).toFixed(1).padStart(5) + '%  (' + c.n + ' battles, avg ' + (c.r / c.n).toFixed(1) + ' rounds, ' + (100 * c.o / c.n).toFixed(0) + '% timed out)';
const add = (c, s) => { c.n++; c.w += s.phase === 'won'; c.r += s.round; c.o += s.phase === 'lost' && /Out of time/.test(s.result); };
const fresh = () => ({ n: 0, w: 0, r: 0, o: 0 });
for (const squad of [['fighter', 'ranger', 'mage'], ['fighter', 'fighter', 'ranger'], ['ranger', 'mage'], ['fighter']]) {
  const c = fresh();
  for (let seed = 1; seed <= N; seed++) { const s = E.newGame(BASE, seed, squad); E.startPlanning(s); add(c, play(s)); }
  console.log('Default fight, ' + squad.join('+').padEnd(22) + pct(c));
}
const cells = {}, widths = {}, all = fresh();
for (let seed = 1; seed <= N; seed++) {
  const s = E.newRandomGame(BASE, seed), key = `${s.random.heroes}v${s.random.monsters}`, w = 2 * s.random.radius + 1, e = play(s);
  for (const c of [all, (cells[key] = cells[key] || fresh()), (widths[w] = widths[w] || fresh())]) add(c, e);
}
console.log('Random battles, overall: ' + pct(all));
console.log('By heroes v monsters:'); for (const k of Object.keys(cells).sort()) console.log('  ' + k + '  ' + pct(cells[k]));
console.log('By room width:'); for (const k of Object.keys(widths).sort()) console.log('  ' + k + '  ' + pct(widths[k]));
