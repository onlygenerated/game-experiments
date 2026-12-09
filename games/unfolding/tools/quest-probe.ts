/** World quests probe (bet 013): how far the explorer gets in each kind of world. `npx vite-node tools/quest-probe.ts [worlds per goal]` */
import { Game } from '../src/engine/game.ts';
import { Rng } from '../src/engine/rng.ts';
import { createWorld } from '../src/engine/world.ts';
import { GOAL_IDS } from '../src/rules/world-model.ts';
import { explorerAction } from '../src/__tests__/bot.ts';

const n = Number(process.argv[2] ?? 30);
for (const goal of GOAL_IDS) {
  const out = { worlds: n, won: 0, diedOnQuestFloor: 0, avgLastFloor: 0, avgDeepest: 0, turnsWhenWon: 0 };
  for (let seed = 1; seed <= n; seed++) {
    const g = Game.start(createWorld(seed, { almanac: `goal:${goal}` }));
    const rng = new Rng(seed);
    for (let i = 0; i < 80000 && !g.run.over; i++) g.act(explorerAction(g, rng));
    out.avgLastFloor += g.world.heart ?? 0;
    out.avgDeepest += g.run.depth;
    if (g.run.won) {
      out.won++;
      out.turnsWhenWon += g.run.turn;
    } else if (g.run.depth === g.world.heart) out.diedOnQuestFloor++;
  }
  out.turnsWhenWon = Math.round(out.turnsWhenWon / Math.max(1, out.won));
  out.avgLastFloor = +(out.avgLastFloor / n).toFixed(1);
  out.avgDeepest = +(out.avgDeepest / n).toFixed(1);
  console.log(goal, JSON.stringify(out));
}
