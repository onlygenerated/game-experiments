/**
 * Throwing probe (bet 021): the explorer AI in worlds of variables with and without throwing
 * piles on the floors: deaths, floor reached, throws per run and of what kind.
 * `npx vite-node tools/throw-probe.ts [worlds=24] [actions=4000]`
 */
import { Game } from '../src/engine/game.ts';
import { Rng } from '../src/engine/rng.ts';
import { THROWING } from '../src/engine/throwing.ts';
import { createWorld } from '../src/engine/world.ts';
import { explorerAction } from '../src/__tests__/bot.ts';

const n = Number(process.argv[2] ?? 24);
const actions = Number(process.argv[3] ?? 4000);
const was = [THROWING.firstFloor, THROWING.perFloor] as const;
for (const on of [false, true]) {
  THROWING.firstFloor = on && was[0];
  THROWING.perFloor = on ? was[1] : 0;
  let deaths = 0;
  let floors = 0;
  let throws = 0;
  let shots = 0;
  let carried = 0;
  for (let seed = 1; seed <= n; seed++) {
    const g = Game.start(createWorld(seed));
    const rng = new Rng(seed);
    for (let i = 0; i < actions && !g.run.over; i++) g.act(explorerAction(g, rng));
    if (g.run.over && !g.run.won) deaths++;
    floors += g.run.depth;
    throws += g.tally['throws'] ?? 0;
    shots += g.tally['shots'] ?? 0;
    carried += g.run.player.inventory.filter((i) => i.kind === 'thrown').reduce((a, i) => a + (i.amount ?? 0), 0);
  }
  const f1 = (x: number) => (Math.round((x / n) * 10) / 10).toString();
  console.log(`${on ? 'with' : 'without'} throwing: ${deaths}/${n} deaths, floor ${f1(floors)}, ${f1(throws)} throws and ${f1(shots)} shots a run, ${f1(carried)} thrown weapons carried at the end`);
}
