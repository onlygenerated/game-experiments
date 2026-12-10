/**
 * Synergy probe (bet 022): the explorer AI in worlds of variables, each character in turn, with
 * synergies on and off: deaths, floor reached, and how often each pair lines up and for how long.
 * `npx vite-node tools/synergy-probe.ts [worlds=40] [actions=4000]`
 */
import { Game } from '../src/engine/game.ts';
import { Rng } from '../src/engine/rng.ts';
import { SYNERGY, SYNERGY_IDS } from '../src/engine/synergies.ts';
import { createWorld } from '../src/engine/world.ts';
import { CHARACTER_IDS } from '../src/rules/characters.ts';
import { explorerAction } from '../src/__tests__/bot.ts';

const n = Number(process.argv[2] ?? 40);
const actions = Number(process.argv[3] ?? 4000);
const f1 = (x: number) => (Math.round(x * 10) / 10).toString();
for (const on of [false, true]) {
  SYNERGY.on = on;
  let deaths = 0;
  let floors = 0;
  let runsWithOne = 0;
  const starts: Record<string, number> = {};
  const turns: Record<string, number> = {};
  for (let seed = 1; seed <= n; seed++) {
    const g = Game.start(createWorld(seed));
    g.chooseCharacter(CHARACTER_IDS[seed % CHARACTER_IDS.length]);
    const rng = new Rng(seed);
    for (let i = 0; i < actions && !g.run.over; i++) g.act(explorerAction(g, rng));
    if (g.run.over && !g.run.won) deaths++;
    floors += g.run.depth;
    let any = false;
    for (const id of SYNERGY_IDS) {
      starts[id] = (starts[id] ?? 0) + (g.tally[`synergy:${id}`] ?? 0);
      turns[id] = (turns[id] ?? 0) + (g.tally[`synergyTurns:${id}`] ?? 0);
      if (g.tally[`synergy:${id}`]) any = true;
    }
    if (any) runsWithOne++;
  }
  console.log(`synergies ${on ? 'on' : 'off'}: ${deaths}/${n} deaths, floor ${f1(floors / n)}, runs with a synergy ${runsWithOne}/${n}`);
  if (on) for (const id of SYNERGY_IDS) console.log(`  ${id}: lined up ${f1(starts[id] / n)} times a run, ${f1(turns[id] / n)} turns on`);
}
