// Win rates of simple squad plans against the two enemies (1000 seeds by default), and which moves each build actually used.
// Usage: node tools/squad.mjs [seeds] [json merged over the rules]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), BASE = require('../src/rules.js');
const N = +process.argv[2] || 1000;
const merge = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k], b[k]); else a[k] = b[k]; } };
if (process.argv[3]) merge(BASE, JSON.parse(process.argv[3]));
const add = (s, type) => E.addAction(s, { type });
const fill = (s, ...types) => { for (let i = 0; i < 50; i++) { if (!types.some((t) => add(s, t))) break; } };
// Move toward the nearest living foe with `type` (a move) while it is farther than `want` hexes (counting from where the plan ends).
const closeTo = (s, type, want, times = 1) => {
  for (let n = 0; n < times; n++) {
    const u = E.active(s), p = E.posBefore(s, u.plan.length), foe = E.nearestFoe(s, u, p);
    if (!foe || E.dist(p, foe) <= want) return;
    const opts = E.legalMoves(s, type).sort((a, b) => E.dist(a, foe) - E.dist(b, foe));
    if (!opts.length || E.dist(opts[0], foe) >= E.dist(p, foe)) return;
    if (!E.addAction(s, { type, by: opts[0].by })) return;
  }
};
const ROLE = {
  ranger: (s) => { closeTo(s, 'dash', 3); fill(s, 'aimedShot', 'quickShot'); },
  mage: (s) => { closeTo(s, 'step', 4); fill(s, 'fireBolt', 'beam'); },
  fighter: (s) => { closeTo(s, 'step', 1, 3); fill(s, 'cleave', 'strike', 'thrust'); },
  'fighter (guard first)': (s) => { add(s, 'guard'); closeTo(s, 'step', 1, 3); fill(s, 'strike', 'cleave', 'thrust'); },
  'fighter (thrust)': (s) => { closeTo(s, 'step', 2, 3); fill(s, 'thrust', 'strike'); },
  'ranger (steps)': (s) => { closeTo(s, 'step', 3, 2); fill(s, 'aimedShot', 'quickShot'); },
  'ranger (quick)': (s) => { closeTo(s, 'step', 3); fill(s, 'quickShot', 'aimedShot'); },
  'mage (blink)': (s) => { closeTo(s, 'blink', 4); fill(s, 'fireBolt', 'beam'); },
  'mage (beam)': (s) => { closeTo(s, 'step', 5); fill(s, 'beam', 'fireBolt'); },
};
const SQUADS = [
  ['fighter', 'ranger', 'mage'], ['fighter', 'fighter', 'ranger'], ['ranger', 'ranger', 'ranger'], ['mage', 'mage', 'mage'],
  ['fighter', 'fighter', 'fighter'], ['fighter', 'ranger'], ['ranger'], ['fighter', 'mage', 'mage'], ['fighter', 'ranger', 'ranger'],
];
const roleOf = (build, variant) => variant[build] || ROLE[build];
const used = {};
const VARIANTS = { default: {}, 'guard first': { fighter: ROLE['fighter (guard first)'] }, 'thrust fighter': { fighter: ROLE['fighter (thrust)'] }, 'quick ranger': { ranger: ROLE['ranger (quick)'] }, 'blink mage': { mage: ROLE['mage (blink)'] } };
function run(squad, variant, seed, focus = true) {
  let s = E.newGame(BASE, seed, squad); E.startPlanning(s);
  for (let r = 0; s.phase === 'plan' && r < 40; r++) {
    for (const h of E.heroes(s)) if (h.alive) {
      E.setActive(s, h.id);
      if (focus) { const foes = E.enemies(s).filter((u) => u.alive).sort((a, b) => a.hp - b.hp); s.target = foes[0].id; }
      roleOf(h.build, variant)(s);
      h.plan.forEach((a) => { const k = h.build + ':' + a.type; used[k] = (used[k] || 0) + 1; });
    }
    s = E.resolveRound(s).state;
  }
  return s;
}
// Every combination of one plan style per build in the squad; report the best, the first (the naive one) and the worst.
const STYLES = { ranger: ['ranger', 'ranger (steps)', 'ranger (quick)'], mage: ['mage', 'mage (blink)', 'mage (beam)'], fighter: ['fighter', 'fighter (guard first)', 'fighter (thrust)'] };
function combos(builds) {
  const kinds = [...new Set(builds)]; let out = [{}];
  for (const k of kinds) out = out.flatMap((o) => STYLES[k].map((st) => ({ ...o, [k]: st })));
  return out;
}
const winRate = (squad, styles) => {
  const variant = {}; for (const [b, st] of Object.entries(styles)) variant[b] = ROLE[st];
  let w = 0, rounds = 0, alive = 0;
  for (let seed = 1; seed <= N; seed++) { const s = run(squad, variant, seed); rounds += s.round; if (s.phase === 'won') { w++; alive += E.heroes(s).filter((h) => h.alive).length; } }
  return { w: w / N, rounds: rounds / N, alive: w ? alive / w : 0 };
};
for (const squad of SQUADS) {
  const res = combos(squad).map((c) => ({ c, ...winRate(squad, c) })).sort((a, b) => b.w - a.w);
  const best = res[0], naive = res.find((r) => Object.entries(r.c).every(([b, st]) => st === STYLES[b][0]));
  const pct = (x) => (100 * x).toFixed(1).padStart(5) + '%';
  console.log(`${squad.join('+').padEnd(22)} best ${pct(best.w)} (${Object.values(best.c).join(', ')}; ${best.rounds.toFixed(1)} rounds, ${best.alive.toFixed(2)} alive)  basic ${pct(naive.w)}  worst ${pct(res[res.length - 1].w)}`);
}
console.log('Moves used by build (planned actions, all runs above):');
for (const b of Object.keys(BASE.builds)) console.log('  ' + b + ': ' + BASE.builds[b].set.map((t) => `${t} ${used[b + ':' + t] || 0}`).join(', '));
