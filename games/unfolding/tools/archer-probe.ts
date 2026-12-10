/**
 * Archer probe: the explorer AI in worlds of variables with and without goblin archers: deaths,
 * deaths to an archer, floor reached, shots taken per run.
 * `npx vite-node tools/archer-probe.ts [worlds=24] [actions=4000]`
 */
import { ARCHERS } from '../src/engine/archers.ts';
import { Game } from '../src/engine/game.ts';
import { Rng } from '../src/engine/rng.ts';
import { createWorld } from '../src/engine/world.ts';
import { explorerAction } from '../src/__tests__/bot.ts';

const n = Number(process.argv[2] ?? 24);
const actions = Number(process.argv[3] ?? 4000);
const share = ARCHERS.share;
for (const on of [false, true]) {
  ARCHERS.share = on ? share : 0;
  let deaths = 0;
  let byArcher = 0;
  let floors = 0;
  let shotsAt = 0;
  for (let seed = 1; seed <= n; seed++) {
    const g = Game.start(createWorld(seed));
    const rng = new Rng(seed);
    for (let i = 0; i < actions && !g.run.over; i++) g.act(explorerAction(g, rng));
    shotsAt += g.tally['shotsTaken'] ?? 0;
    if (g.run.over && !g.run.won) {
      deaths++;
      if (/archer/.test(g.run.cause ?? '')) byArcher++;
    }
    floors += g.run.depth;
  }
  const f1 = (x: number) => (Math.round((x / n) * 10) / 10).toString();
  console.log(`${on ? 'with' : 'without'} archers: ${deaths}/${n} deaths (${byArcher} to an archer), floor ${f1(floors)}, ${f1(shotsAt)} shots at the hero a run`);
}
