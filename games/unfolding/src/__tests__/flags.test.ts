import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../engine/balance.ts';
import { distanceMap, idx } from '../engine/dungeon.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { T_WALL } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { rollModel } from '../rules/world-model.ts';
import { worldCard } from '../copy/world-text.ts';
import { explorerAction } from './bot.ts';

/** Play with the explorer until a depth is reached (or the run ends). */
function playTo(g: Game, depth: number, seed: number, cap = 6000) {
  const rng = new Rng(seed);
  for (let i = 0; i < cap && !g.run.over && g.run.depth < depth; i++) g.act(explorerAction(g, rng));
}

/** Walk the hero onto a tile directly (tests only). */
const teleport = (g: Game, x: number, y: number) => Object.assign(g.run.player, { x, y });

describe('bet 008 flags and the Maze layout', () => {
  it('flags roll in about one world in eight each, never two at once', () => {
    const n = { hunted: 0, 'locked-stairs': 0 };
    for (let s = 1; s <= 1000; s++) {
      const f = rollModel(s).flags;
      expect(f.length).toBeLessThanOrEqual(1);
      for (const x of f) n[x]++;
    }
    for (const v of Object.values(n)) {
      expect(v).toBeGreaterThan(60);
      expect(v).toBeLessThan(200);
    }
    expect(worldCard(createWorld(2, { almanac: 'flag:hunted' }).model!).flags.map((f) => f.name)).toEqual(['Hunted']);
  });

  it('Maze: one-tile corridors, everything reachable, and the AI finds the way down', () => {
    let mazes = 0;
    for (let s = 1; s < 200; s++) if (rollModel(s).floors.maze > 0) mazes++;
    expect(mazes).toBeGreaterThan(20);
    for (const seed of [3, 7, 11]) {
      const g = Game.start(createWorld(seed, { almanac: 'layout:maze' }), true);
      const f = g.run.floor;
      expect(f.maze).toBe(true);
      const dist = distanceMap(f, f.start);
      expect(dist[idx(f, f.stairs.x, f.stairs.y)]).toBeGreaterThan(10);
      let open = 0;
      let reached = 0;
      let wide = 0;
      for (let i = 0; i < f.tiles.length; i++) {
        if (f.tiles[i] === T_WALL) continue;
        open++;
        if (dist[i] >= 0) reached++;
        // A 2x2 open block: rare in a maze (only in its few chambers).
        if (f.tiles[i + 1] !== T_WALL && f.tiles[i + f.w] !== T_WALL && f.tiles[i + f.w + 1] !== T_WALL) wide++;
      }
      expect(reached).toBe(open);
      expect(wide).toBeLessThan(open * 0.1);
      playTo(g, 3, seed);
      expect(g.run.over || g.run.depth >= 3).toBe(true);
      if (!g.run.over) expect(g.run.floor.maze).toBe(true);
    }
  });

  it('Locked stairs: the way down stays shut until the key is found; the AI fetches it', () => {
    const g = Game.start(createWorld(5, { almanac: 'flag:locked-stairs' }), true);
    const f = g.run.floor;
    expect(f.key).toBeTruthy();
    const d = distanceMap(f, f.stairs);
    expect(d[idx(f, f.key!.x, f.key!.y)]).toBeGreaterThan(0);
    g.run.monsters = [];
    teleport(g, f.stairs.x, f.stairs.y);
    expect(g.act({ type: 'descend' })).toBe(false);
    expect(g.run.depth).toBe(1);
    // Step onto the key from a neighbouring open tile.
    const k = f.key!;
    const from = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([dx, dy]) => ({ x: k.x + dx, y: k.y + dy })).find((p) => f.tiles[idx(f, p.x, p.y)] !== T_WALL)!;
    teleport(g, from.x, from.y);
    g.act({ type: 'move', dx: k.x - from.x, dy: k.y - from.y });
    expect(f.key).toBeNull();
    teleport(g, f.stairs.x, f.stairs.y);
    expect(g.act({ type: 'descend' })).toBe(true);
    expect(g.run.depth).toBe(2);
    expect(g.run.floor.key).toBeTruthy();

    let deep = 0;
    for (const seed of [1, 2, 3, 4]) {
      const h = Game.start(createWorld(seed, { almanac: 'flag:locked-stairs' }), true);
      playTo(h, 4, seed);
      deep += h.run.depth;
      expect(h.tally.keysFound ?? 0).toBeGreaterThanOrEqual(h.run.depth - 1);
    }
    expect(deep).toBeGreaterThan(8);
    // Four runs to floor 4 now meet a boss on floor 3 (bet 019's steps of 3), which takes longer than 5 s.
  }, 30_000);

  it('Hunted: from floor 2, the hunter follows you down after a while, keeps its wounds, and stays dead', () => {
    const g = Game.start(createWorld(8, { almanac: 'flag:hunted' }), true);
    g.run.monsters = [];
    const f1 = g.run.floor;
    teleport(g, f1.stairs.x, f1.stairs.y);
    g.act({ type: 'descend' });
    g.run.monsters = [];
    for (let i = 0; i < B.flags.hunterDelay - 2; i++) g.act({ type: 'wait' });
    expect(g.run.monsters.some((m) => m.hunter)).toBe(false);
    for (let i = 0; i < 3; i++) g.act({ type: 'wait' });
    const hunter = g.run.monsters.find((m) => m.hunter)!;
    expect(hunter).toBeDefined();
    expect(hunter.kind).toBe(g.world.model!.descriptors.family);
    expect(hunter.aware).toBe(true);
    expect(g.monsterName(hunter)).toMatch(/^the hunting /);
    // Wound it, leave, and it arrives on the next floor with the same HP.
    hunter.hp = 3;
    g.run.monsters = [hunter];
    const f2 = g.run.floor;
    f2.key = null;
    teleport(g, f2.stairs.x, f2.stairs.y);
    g.act({ type: 'descend' });
    g.run.monsters = [];
    for (let i = 0; i < B.flags.hunterDelay + 1; i++) g.act({ type: 'wait' });
    const again = g.run.monsters.find((m) => m.hunter);
    expect(again?.hp).toBe(3);
    // Kill it: it never comes back.
    const kill = (g as unknown as { kill(m: unknown): void }).kill.bind(g);
    kill(again);
    expect(g.run.hunter?.dead).toBe(true);
    const f3 = g.run.floor;
    teleport(g, f3.stairs.x, f3.stairs.y);
    g.act({ type: 'descend' });
    g.run.monsters = [];
    for (let i = 0; i < B.flags.hunterDelay * 2; i++) g.act({ type: 'wait' });
    expect(g.run.monsters.some((m) => m.hunter)).toBe(false);
  });

  it('the AI plays hunted worlds without getting stuck', () => {
    for (const seed of [2, 6]) {
      const g = Game.start(createWorld(seed, { almanac: 'flag:hunted' }), true);
      playTo(g, 4, seed);
      expect(g.run.over || g.run.depth >= 4).toBe(true);
    }
  });
});
