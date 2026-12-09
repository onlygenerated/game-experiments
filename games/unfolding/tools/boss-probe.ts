/** Bosses probe: how the explorer fares on boss floors. `npx vite-node tools/boss-probe.ts [worlds]` */
import { Game } from '../src/engine/game.ts';
import { Rng } from '../src/engine/rng.ts';
import { createWorld } from '../src/engine/world.ts';
import { explorerAction } from '../src/__tests__/bot.ts';

const n = Number(process.argv[2] ?? 40);
const out = { reached5: 0, met: 0, killed: 0, fled: 0, diedOnBossFloor: 0, diedToBoss: 0 };
for (let seed = 1; seed <= n; seed++) {
  const g = Game.start(createWorld(seed));
  const rng = new Rng(seed);
  let habit = '';
  let fled = false;
  for (let i = 0; i < 40000 && !g.run.over && g.run.depth <= 10; i++) {
    const before = g.run.depth;
    g.act(explorerAction(g, rng, { why: (h) => (habit = h) }));
    for (const e of g.events) if (e.type === 'boss') out.met++;
    g.events = [];
    if (habit === 'boss' && g.run.monsters.some((m) => m.boss && m.aware)) fled = true;
    if (g.run.depth > before && g.bossFloor(before) && fled) {
      out.fled++;
      fled = false;
    }
    if (g.run.depth === 5 && before === 4) out.reached5++;
  }
  out.killed += g.tally.bossesKilled ?? 0;
  if (g.run.over && !g.run.won && g.bossFloor(g.run.depth)) {
    out.diedOnBossFloor++;
    if (/Rat King|Matriarch|Warlord|Slime Mother/.test(g.run.cause ?? '')) out.diedToBoss++;
  }
}
console.log(JSON.stringify(out));
