import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { createWorld } from '../engine/world.ts';
import { idx } from '../engine/dungeon.ts';
import { Rng } from '../engine/rng.ts';
import { T_FLOOR, T_WALL, type Item } from '../engine/types.ts';
import { explorerAction } from './bot.ts';

/** B-28: an open, lit, empty floor with the hero in the middle, so only what a test adds pulls them. */
function openFloor(seed: number): Game {
  const g = Game.start(createWorld(seed));
  const f = g.run.floor;
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) f.tiles[idx(f, x, y)] = x === 0 || y === 0 || x === f.w - 1 || y === f.h - 1 ? T_WALL : T_FLOOR;
  f.rooms = [];
  f.glimmer = {};
  f.shrine = undefined;
  f.merchant = undefined;
  f.key = undefined;
  f.explored = new Array(f.w * f.h).fill(1);
  g.run.monsters = [];
  g.run.items = [];
  g.run.turn = 10;
  const p = g.run.player;
  p.x = f.w >> 1;
  p.y = f.h >> 1;
  p.satiety = 900;
  f.stairs = { x: 1, y: 1 };
  return g;
}

const gold = (id: number): Item => ({ id, kind: 'gold', amount: 5, weight: 0, element: null, dur: 0, maxDur: 0, key: 'gold', name: 'Gold' }) as unknown as Item;

describe('the AI explores like a careful player (B-28)', () => {
  it('walks around a known ember stone when another way exists', () => {
    const g = openFloor(3);
    expect(g.has('elements')).toBe(true);
    const f = g.run.floor;
    const p = g.run.player;
    // Gold four steps east, behind a short line of ember stones with open floor round its ends.
    g.run.items = [{ item: gold(9001), x: p.x + 4, y: p.y }];
    const embers = [-2, -1, 0, 1, 2].map((dy) => idx(f, p.x + 2, p.y + dy));
    for (const e of embers) f.glimmer[e] = 'ember';
    const rng = new Rng(1);
    const stood: number[] = [];
    for (let i = 0; i < 16 && g.run.items.length; i++) {
      g.act(explorerAction(g, rng));
      stood.push(idx(f, p.x, p.y));
    }
    expect(g.run.items.length).toBe(0);
    expect(stood.filter((i) => embers.includes(i))).toEqual([]);
  });

  it('keeps going for the target it chose when a nearer one turns up behind it', () => {
    const g = openFloor(3);
    const p = g.run.player;
    const x0 = p.x;
    g.run.items = [{ item: gold(9001), x: x0 - 9, y: p.y }];
    const rng = new Rng(1);
    g.act(explorerAction(g, rng));
    expect(p.x).toBe(x0 - 1);
    // Something nearer, the other way (past the detour reach): a careless explorer turns round for it.
    g.run.items.push({ item: gold(9002), x: x0 + 6, y: p.y });
    const xs: number[] = [];
    for (let i = 0; i < 8; i++) {
      g.act(explorerAction(g, rng));
      xs.push(p.x);
    }
    expect(xs.every((x, i) => x < (i ? xs[i - 1] : x0 - 1))).toBe(true);
    expect(g.run.items.some((fi) => fi.item.id === 9001)).toBe(false);
  });
});
