// Win rates of fixed hero plans, per build, against the AI (from the default start), and which moves each plan uses.
// Usage: node tools/balance.mjs [seeds]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js'), BASE = require('../src/rules.js');
const N = +process.argv[2] || 1000;
// Optional 2nd argument: a JSON object merged over the rules, to try numbers without editing rules.js (e.g. '{"enemy":{"hp":30}}').
const merge = (a, b) => { for (const k of Object.keys(b)) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) merge(a[k], b[k]); else a[k] = b[k]; } };
if (process.argv[3]) merge(BASE, JSON.parse(process.argv[3]));
const QUIET = !!process.env.QUIET;
// Add `type` repeatedly until nothing fits (attacks), once (movement).
const add = (s, type) => E.addAction(s, { type, target: 'enemy' });
const fill = (...types) => (s) => { for (let i = 0; i < 50; i++) { if (!types.some((t) => add(s, t))) break; } };
// A movement move to the side of the line to the enemy (largest sideways offset), or toward / away from it.
const go = (how) => (s, type) => {
  const p = E.posBefore(s, s.plan.length), a = E.toPixel(p.q, p.r), b = E.toPixel(s.enemy.q, s.enemy.r);
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const score = (m) => { const c = E.toPixel(m.q, m.r), vx = c.x - a.x, vy = c.y - a.y;
    return how === 'side' ? Math.abs((vx * dy - vy * dx) / len) : how === 'toward' ? (vx * dx + vy * dy) / len : -(vx * dx + vy * dy) / len; };
  const opts = E.legalMoves(s, type).sort((m, n) => score(n) - score(m));
  return opts.length ? E.addAction(s, { type, by: opts[0].by }) : false;
};
const side = go('side'), toward = go('toward'), away = go('away');
const seq = (...steps) => (s) => steps.forEach((f) => f(s));
const one = (type, how) => (s) => how(s, type);
const PLANS = {
  ranger: {
    'all Quick Shots': fill('quickShot'),
    'all Aimed Shots': fill('aimedShot'),
    'Aimed Shots, Quick to fill': fill('aimedShot', 'quickShot'),
    'Step aside, then Aimed + Quick': seq(one('step', side), fill('aimedShot', 'quickShot')),
    'Dash aside, then Aimed + Quick': seq(one('dash', side), fill('aimedShot', 'quickShot')),
    'Dash aside, then Quick Shots': seq(one('dash', side), fill('quickShot')),
    'Dash toward, then Aimed + Quick': seq(one('dash', toward), fill('aimedShot', 'quickShot')),
    'Step toward, then Aimed + Quick': seq(one('step', toward), fill('aimedShot', 'quickShot')),
    'Two Steps aside, then Aimed + Quick': seq(one('step', side), one('step', side), fill('aimedShot', 'quickShot')),
  },
  mage: {
    'all Beam': fill('beam'),
    'Beam, Fire Bolt to fill': fill('beam', 'fireBolt'),
    'Blink aside, then Beam': seq(one('blink', side), fill('beam', 'fireBolt')),
    'Blink toward, then Fire Bolts': seq(one('blink', toward), fill('fireBolt', 'beam')),
    'Step aside, then Beam': seq(one('step', side), fill('beam', 'fireBolt')),
    'Step toward, then Bolt + Beam': seq(one('step', toward), fill('fireBolt', 'beam')),
    'Step toward, then Beam + Bolt': seq(one('step', toward), fill('beam', 'fireBolt')),
    'Fire Bolts only (when in range)': fill('fireBolt'),
  },
};
const used = {}, enemyUsed = {};
for (const build of Object.keys(BASE.builds)) {
  const st = BASE.builds[build], rr = E.newGame(BASE, 1, build).rules;
  if (!PLANS[build]) continue;   // only the one-hero game is simulated here; squads are in tools/squad.mjs
  console.log(`${st.name} (dex ${st.dex}, int ${st.int}): ` + st.set.map((t) => `${BASE.moves[t].short} ${E.cost(rr, 'hero', t)}`).join(', '));
  for (const [name, make] of Object.entries(PLANS[build])) {
    let wins = 0, losses = 0, capped = 0, rounds = 0;
    for (let seed = 1; seed <= N; seed++) {
      let s = E.newGame(BASE, seed, build); E.startPlanning(s);
      let r = 0;
      for (; s.phase === 'plan' && r < 40; r++) {
        make(s);
        s.plan.forEach((a) => { used[build + ':' + name + ':' + a.type] = (used[build + ':' + name + ':' + a.type] || 0) + 1; });
        s.enemyPlan.forEach((a) => { enemyUsed[a.type] = (enemyUsed[a.type] || 0) + 1; });
        s = E.resolveRound(s).state;
      }
      rounds += r;
      if (s.phase === 'won') wins++; else if (s.phase === 'lost') losses++; else capped++;
    }
    console.log(`  ${name}: won ${(100 * wins / N).toFixed(1)}%  lost ${(100 * losses / N).toFixed(1)}%  unfinished ${capped}  avg rounds ${(rounds / N).toFixed(1)}`);
  }
}
const seen = new Set(Object.keys(used).map((k) => k.split(':')[2]));
console.log('Hero moves never in any plan above:', Object.values(BASE.builds).flatMap((b) => b.set).filter((t, i, a) => a.indexOf(t) === i && !seen.has(t)).join(', ') || 'none');
console.log('Enemy actions planned across all games above:', BASE.enemy.set.map((t) => `${t} ${enemyUsed[t] || 0}`).join(', '));
