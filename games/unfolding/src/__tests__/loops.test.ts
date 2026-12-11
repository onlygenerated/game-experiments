import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { memoryKV, Store, createWorld } from '../engine/world.ts';
import type { Item } from '../engine/types.ts';
import { ManyWorlds } from '../ui/many-worlds.ts';
import { explorerAction } from './bot.ts';
import { Rng } from '../engine/rng.ts';

/** Strictly A, B, A, B, ... for `n` turns in a row somewhere in `at`. */
function bounced(at: string[], n: number): boolean {
  for (let i = n; i <= at.length; i++) {
    const w = at.slice(i - n, i);
    if (new Set(w).size === 2 && w.every((k, j) => j < 2 || k === w[j - 2])) return true;
  }
  return false;
}

describe('the AI never walks back and forth between two tiles (B-18)', () => {
  it('past a sleeping boss it gives up the room behind it instead of turning back forever', () => {
    // Phil's playtest, 2026-12-11. Seed found by a probe: floor 3 of the third world, a Slime boss asleep in the way.
    const kv = memoryKV();
    let t = 0;
    const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
    many.setAlerting(false);
    const ids = [0, 1, 2, 3, 4].map((k) => many.create(2700 + k).id);
    for (const id of ids) many.quickHero(id);
    for (const id of ids.slice(0, 3)) many.pin(id)!.running = true;
    const lane = many.lanes[2];
    const at: string[] = [];
    for (let i = 0; i < 1500 && !lane.game.run.over; i++) {
      for (const l of many.lanes) if (!l.game.run.over) many.step(l, true);
      const g = lane.game;
      at.push(`${lane.worldId}:${g.run.depth}:${g.run.player.x},${g.run.player.y}`);
    }
    expect(bounced(at, 40)).toBe(false);
  });

  it('on an errand with a full pack, it makes room and takes the weapon it came for', () => {
    const g = Game.start(createWorld(31));
    g.run.turn = 10;
    g.run.monsters = [];
    const p = g.run.player;
    p.satiety = 900;
    p.errand = { home: 'w-home', family: 'rat' };
    const base = structuredClone(g.run.items.find((fi) => fi.item.kind === 'weapon')?.item ?? p.weapon!) as Item;
    const want: Item = { ...base, id: 7001, kind: 'weapon', enchant: 'slaying', slays: 'rat', curse: undefined };
    g.run.items = [{ item: want, x: p.x, y: p.y }];
    // A pack of food and potions only: no spare arms for the old "drop junk" rule to shed.
    const food = { id: 0, kind: 'food', weight: 0, element: null, dur: 0, maxDur: 0, key: 'food:0', name: 'Ration', nourish: 300 } as Item;
    p.inventory = Array.from({ length: 12 }, (_, i) => ({ ...structuredClone(food), id: 8000 + i }));
    const rng = new Rng(5);
    const seen = new Set<string>();
    for (let i = 0; i < 20 && !g.errandDone(); i++) {
      g.act(explorerAction(g, rng));
      seen.add(`${p.x},${p.y}`);
    }
    expect(g.errandDone()).toBe('w-home');
    expect([p.weapon, ...p.inventory].some((x) => x?.id === 7001)).toBe(true);
  });
});
