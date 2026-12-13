// Win rate of the computer-played squad in tick-clock mode: the default fight (mixed squad) and random battles (overall and by heroes v monsters).
// Usage: node tools/tick.mjs [seeds] [json merged over the rules]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), BASE = require('../src/rules.js');
require('../src/tick.js');
const N = +process.argv[2] || 1000;
const merge = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k], b[k]); else a[k] = b[k]; } };
if (process.argv[3]) merge(BASE, JSON.parse(process.argv[3]));
const play = (s) => { E.startTick(s); for (let n = 0; s.phase === 'plan' && n < 5000; n++) E.tickAct(s, E.tickChoose(s, E.tickActor(s))); return s; };
const R = E.tickRules(BASE);
const pct = (c) => (100 * c.w / c.n).toFixed(1).padStart(5) + '%  (' + c.n + ' battles, avg ' + (c.t / c.n).toFixed(0) + ' ticks)';
const one = (build) => { const c = { n: 0, w: 0, t: 0 }; for (let seed = 1; seed <= N; seed++) { const s = play(build(seed)); c.n++; c.w += s.phase === 'won'; c.t += E.tickNow(s); } return c; };
for (const squad of [['fighter', 'ranger', 'mage'], ['fighter', 'fighter', 'ranger'], ['ranger', 'mage'], ['fighter']]) {
  console.log('Default fight, ' + squad.join('+').padEnd(22) + pct(one((seed) => { const s = E.newGame(R, seed, squad); E.startPlanning(s); return s; })));
}
const cells = {}, widths = {}; let all = { n: 0, w: 0, t: 0 };
for (let seed = 1; seed <= N; seed++) {
  const s = E.newRandomGame(R, seed), key = `${s.random.heroes}v${s.random.monsters}`, w = 2 * s.random.radius + 1;
  play(s);
  for (const c of [all, (cells[key] = cells[key] || { n: 0, w: 0, t: 0 }), (widths[w] = widths[w] || { n: 0, w: 0, t: 0 })]) { c.n++; c.w += s.phase === 'won'; c.t += E.tickNow(s); }
}
console.log('Random battles, overall: ' + pct(all));
console.log('By heroes v monsters:'); for (const k of Object.keys(cells).sort()) console.log('  ' + k + '  ' + pct(cells[k]));
console.log('By room width:'); for (const k of Object.keys(widths).sort()) console.log('  ' + k + '  ' + pct(widths[k]));
