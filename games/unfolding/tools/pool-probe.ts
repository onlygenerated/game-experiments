/**
 * World pool probe (I-36 / I-28): a hero of level L sent into worlds of difficulty D.
 * Each hero is grown in a difficulty-1 world until level L, then brings their level, stats and
 * best item (as a winner would) into a fresh world. `npx vite-node tools/pool-probe.ts [worlds]`
 */
import { Game } from '../src/engine/game.ts';
import { Rng } from '../src/engine/rng.ts';
import { createWorld } from '../src/engine/world.ts';
import { keepScore } from '../src/engine/unlocks.ts';
import { explorerAction } from '../src/__tests__/bot.ts';
import type { Item, Player } from '../src/engine/types.ts';

const n = Number(process.argv[2] ?? 20);
const play = (g: Game, seed: number, until: (g: Game) => boolean = () => false) => {
  const rng = new Rng(seed);
  for (let i = 0; i < 80000 && !g.run.over && !until(g); i++) g.act(explorerAction(g, rng));
};

/** A level-L hero: their level, xp, stats and best item, grown in world `seed`. */
function grow(level: number, seed: number): { p: Partial<Player>; item: Item | null } | null {
  const g = Game.start(createWorld(seed + 5000));
  play(g, seed, (g) => g.run.player.level >= level);
  const p = g.run.player;
  if (p.level < level) return null;
  const all = [p.weapon, p.armor, p.bow, ...p.inventory].filter(Boolean) as Item[];
  const item = all.sort((a, b) => keepScore(b) - keepScore(a))[0] ?? null;
  return { p: { level: p.level, xp: 0, str: p.str, agi: p.agi, vit: p.vit }, item };
}

console.log('level x difficulty: won/tried, levels gained, floor reached');
for (const L of [1, 3, 5, 7]) {
  const heroes = Array.from({ length: n }, (_, i) => (L === 1 ? { p: {}, item: null } : grow(L, i + 1)));
  const row: string[] = [];
  for (const D of [1, L - 2, L, L + 2].filter((d, i, a) => d >= 1 && a.indexOf(d) === i)) {
    let won = 0, tried = 0, gained = 0, depth = 0;
    heroes.forEach((h, i) => {
      if (!h) return;
      const g = Game.start(createWorld(i + 1, { difficulty: D }));
      Object.assign(g.run.player, h.p);
      if (h.item) {
        const it = structuredClone(h.item);
        const p = g.run.player;
        if (it.kind === 'weapon') p.weapon = it; else if (it.kind === 'armor') p.armor = it; else if (it.kind === 'bow') p.bow = it; else p.inventory.push(it);
      }
      g.run.player.hp = g.stats.maxHp;
      const start = g.run.player.level;
      play(g, i + 1);
      tried++;
      if (g.run.won) won++;
      gained += g.run.player.level - start;
      depth += g.run.depth;
    });
    row.push(`D${D}: ${won}/${tried} +${(gained / Math.max(1, tried)).toFixed(1)}lv f${(depth / Math.max(1, tried)).toFixed(1)}`);
  }
  console.log(`L${L}  ${row.join('   ')}`);
}
