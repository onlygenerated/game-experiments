import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../engine/balance.ts';
import { distanceMap, idx } from '../engine/dungeon.ts';
import { Game, type GameEvent } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import type { Monster } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { BOSS_NAMES } from '../copy/world-text.ts';
import { bossAction, canBeatBoss, explorerAction } from './bot.ts';

/** Jump straight to a floor (tests only). */
const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);
const bossOf = (g: Game) => g.run.monsters.find((m) => m.boss);
/** The first boss floor. */
const E = B.bosses.every;

describe('bosses', () => {
  it('guard the stairs down on every 3rd floor and the Heart floor, in the Ruling family', () => {
    for (const family of ['rat', 'bat', 'goblin', 'slime'] as const) {
      const g = Game.start(createWorld(11, { almanac: `family:${family}` }));
      expect(g.bossFloor(E - 1)).toBe(false);
      expect(g.bossFloor(B.bosses.every)).toBe(true);
      if (g.world.heart) expect(g.bossFloor(g.world.heart)).toBe(true);
      enter(g, E - 1);
      expect(bossOf(g)).toBeUndefined();
      enter(g, E);
      const boss = bossOf(g)!;
      expect(boss.kind).toBe(family);
      expect(g.monsterName(boss)).toBe(BOSS_NAMES[family]);
      const f = g.run.floor;
      // Next to the stairs (or as near as the floor allows), never on them.
      const d = distanceMap(f, f.stairs)[idx(f, boss.x, boss.y)];
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThanOrEqual(3);
      // Much tougher than the same family on this floor.
      expect(boss.maxHp).toBeGreaterThanOrEqual(3 * 3);
    }
  });

  it('only worlds of variables have bosses', () => {
    const g = Game.start(createWorld(11, { rulebook: true }));
    expect(g.world.model).toBeFalsy();
    expect(g.bossFloor(E)).toBe(false);
  });

  it('a boss in sight fires one event and a flashed line; killing it drops arms', () => {
    const g = Game.start(createWorld(11, { almanac: 'family:goblin' }));
    enter(g, E);
    const boss = bossOf(g)!;
    g.events = [];
    // Stand beside it.
    const f = g.run.floor;
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]
      .map(([dx, dy]) => ({ x: boss.x + dx, y: boss.y + dy }))
      .find((p) => distanceMap(f, f.start)[idx(f, p.x, p.y)] >= 0 && !g.monsterAt(p.x, p.y))!;
    Object.assign(g.run.player, spot);
    g.refreshVision();
    g.refreshVision();
    const seen = g.events.filter((e): e is Extract<GameEvent, { type: 'boss' }> => e.type === 'boss');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ id: boss.id, name: BOSS_NAMES.goblin, depth: E });
    expect(g.events.some((e) => e.type === 'say' && /Goblin Warlord/.test(e.text))).toBe(true);
    expect(g.bossInSight()).toBe(boss);
    // Kill it.
    const items = g.run.items.length;
    boss.hp = 1;
    g.run.player.hp = 999;
    for (let i = 0; i < 20 && bossOf(g); i++) g.act({ type: 'move', dx: boss.x - spot.x, dy: boss.y - spot.y });
    expect(bossOf(g)).toBeUndefined();
    const drops = g.run.items.slice(items).filter((i) => i.x === boss.x && i.y === boss.y);
    expect(drops.some((i) => i.item.kind === 'weapon' || i.item.kind === 'armor')).toBe(true);
  });

  it('the bot fights a boss it can beat and runs past one it cannot', () => {
    const g = Game.start(createWorld(11, { almanac: 'family:slime' }));
    enter(g, E);
    const boss = bossOf(g)! as Monster;
    boss.spotted = true;
    boss.aware = true;
    const p = g.run.player;
    p.inventory = [];
    // Hopeless: a weak hero against a huge boss.
    boss.hp = boss.maxHp = 500;
    expect(canBeatBoss(g, boss)).toBe(false);
    const run = bossAction(g, new Rng(1));
    expect(run && run !== 'avoid' && (run.type === 'move' || run.type === 'descend')).toBe(true);
    // Asleep and hopeless: steer around it.
    boss.aware = false;
    expect(bossAction(g, new Rng(1))).toBe('avoid');
    // Easy: fight it like any foe.
    boss.hp = 1;
    expect(canBeatBoss(g, boss)).toBe(true);
    expect(bossAction(g, new Rng(1))).toBeNull();
  });

  it('the explorer gets past boss floors in real runs', () => {
    let pastFive = 0;
    let met = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = Game.start(createWorld(seed, { almanac: 'toughness:20' }));
      const rng = new Rng(seed);
      for (let i = 0; i < 15000 && !g.run.over && g.run.depth <= 5; i++) {
        g.act(explorerAction(g, rng));
        if (g.events.some((e) => e.type === 'boss')) met++;
        g.events = [];
      }
      if (g.run.depth > 5) pastFive++;
    }
    expect(met).toBeGreaterThan(0);
    expect(pastFive).toBeGreaterThan(0);
  }, 60_000);
});
