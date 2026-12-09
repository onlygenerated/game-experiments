/**
 * Gated floors probe (bet 019): how the explorer fares on each step of 3 floors, and on the hard
 * step with and without a weapon that slays the Ruling family (the help from another world).
 * `npx vite-node tools/gate-probe.ts [worlds]`
 */
import { applyEnchant } from '../src/engine/enchantments.ts';
import { Game } from '../src/engine/game.ts';
import { GATES } from '../src/engine/gates.ts';
import { Rng } from '../src/engine/rng.ts';
import { createWorld } from '../src/engine/world.ts';
import { explorerAction } from '../src/__tests__/bot.ts';

const n = Number(process.argv[2] ?? 40);
// Try other numbers: DEEPER=4 BOSS_HP=6 BOSS_ATK=3
if (process.env.DEEPER) GATES.deeper = Number(process.env.DEEPER);
if (process.env.BOSS_HP) GATES.boss.hp = Number(process.env.BOSS_HP);
if (process.env.FAMILY) GATES.family = Number(process.env.FAMILY);
if (process.env.BOSS_ATK) GATES.boss.atk = Number(process.env.BOSS_ATK);
console.log(JSON.stringify(GATES));
for (const help of [false, true]) {
  const out = { help, gated: 0, diedOnStep: [0, 0, 0], reachedHard: 0, passedHard: 0, stalled: 0, bossesKilled: 0 };
  const start = Number(process.env.START ?? 1);
  for (let seed = start; seed < start + n; seed++) {
    const g = Game.start(createWorld(seed));
    const gate = g.gate();
    if (!gate || gate.to < 9 || g.questFloor(gate.to)) continue;
    out.gated++;
    const rng = new Rng(seed);
    let given = false;
    for (let i = 0; i < 60000 && !g.run.over && g.run.depth <= gate.to; i++) {
      if (help && !given && g.run.depth === gate.from) {
        // Carried in from another world: the hero's weapon slays this world's Ruling family.
        given = true;
        const w = g.run.player.weapon;
        if (w && !w.curse) {
          applyEnchant(w, 'slaying', new Rng(seed));
          w.slays = gate.family;
        }
      }
      g.act(explorerAction(g, rng));
      g.events = [];
    }
    out.bossesKilled += g.tally.bossesKilled ?? 0;
    if (g.run.depth >= gate.from) out.reachedHard++;
    if (g.run.depth > gate.to) out.passedHard++;
    else if (g.run.over) out.diedOnStep[Math.min(2, Math.ceil(g.run.depth / 3) - 1)]++;
    else out.stalled++;
  }
  console.log(JSON.stringify(out));
}
