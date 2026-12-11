import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../engine/balance.ts';
import { Game, type GameEvent } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { createWorld } from '../engine/world.ts';
import { GOAL_IDS, rollGoal, rollModel } from '../rules/world-model.ts';
import { questTarget } from '../story/names.ts';
import { explorerAction } from './bot.ts';

/** Jump straight to a floor (tests only). */
const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);
const quests = (g: Game) => g.events.filter((e): e is Extract<GameEvent, { type: 'quest' }> => e.type === 'quest');

describe('world quests (bet 014)', () => {
  it('every Goal rolls, on its own stream, and sets the last floor from its range', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const goal = rollGoal(seed);
      seen.add(goal);
      expect(rollModel(seed).descriptors.goal).toBe(goal);
      const w = createWorld(seed);
      const [lo, hi] = goal === 'bottom' ? B.heart.depth : B.quests.depth[goal];
      expect(w.heart).toBeGreaterThanOrEqual(lo);
      expect(w.heart).toBeLessThanOrEqual(hi);
    }
    expect([...seen].sort()).toEqual([...GOAL_IDS].sort());
  });

  it('names its target, the same every time', () => {
    expect(questTarget(5, 'bottom', 'rat')).toBeNull();
    expect(questTarget(5, 'slay', 'rat')).toMatch(/, the Rat King$/);
    expect(questTarget(5, 'relic', 'rat')).toBe(questTarget(5, 'relic', 'goblin'));
    const g = Game.start(createWorld(3, { almanac: 'goal:slay,family:bat' }));
    expect(g.quest().line).toBe(`Goal: slay ${g.quest().target} on floor ${g.world.heart}.`);
    expect(g.quest().line).toMatch(/Bat Matriarch/);
  });

  it('Slay: the Warden guards the last stairs, which lead nowhere until it dies; killing it wins', () => {
    const g = Game.start(createWorld(7, { almanac: 'goal:slay,family:goblin' }));
    const depth = g.world.heart!;
    g.events = [];
    enter(g, depth);
    expect(quests(g).map((e) => e.step)).toEqual(['near']);
    const w = g.warden()!;
    expect(w.boss).toBe(true);
    expect(g.monsterName(w)).toBe(g.quest().target);
    // Tougher than an ordinary boss (HP ×4 instead of ×3).
    expect(w.maxHp).toBeGreaterThanOrEqual(B.quests.warden.hp * 3);
    // The stairs don't end the run.
    const f = g.run.floor;
    Object.assign(g.run.player, f.stairs);
    g.act({ type: 'descend' });
    expect(g.run.over).toBe(false);
    expect(g.run.depth).toBe(depth);
    // Slaying it does.
    g.events = [];
    (g as unknown as { kill(m: unknown): void }).kill(w);
    expect(g.run.over).toBe(true);
    expect(g.run.won).toBe(true);
    expect(g.quest().done).toBe(true);
    expect(quests(g).map((e) => e.step)).toEqual(['done']);
    expect(g.events.some((e) => e.type === 'victory')).toBe(true);
    expect(g.run.cause).toMatch(/^slew .+ on floor \d+$/);
  });

  it('Relic: it lies far from the stairs with sleeping guards; stepping on it wins', () => {
    const g = Game.start(createWorld(9, { almanac: 'goal:relic,family:rat' }));
    enter(g, g.world.heart!);
    const f = g.run.floor;
    const relic = f.relic!;
    expect(relic).toBeTruthy();
    expect(relic.x === f.stairs.x && relic.y === f.stairs.y).toBe(false);
    const guards = g.run.monsters.filter((m) => !m.boss && !m.aware && Math.max(Math.abs(m.x - relic.x), Math.abs(m.y - relic.y)) <= 4);
    expect(guards.length).toBeGreaterThanOrEqual(B.quests.relic.guards[0]);
    // Its first sight is news.
    g.events = [];
    Object.assign(g.run.player, relic);
    g.refreshVision();
    expect(quests(g).map((e) => e.step)).toEqual(['seen']);
    // Step off and back on to take it.
    const off = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: relic.x + dx, y: relic.y + dy })).find((p) => f.tiles[p.y * f.w + p.x] === f.tiles[relic.y * f.w + relic.x] && !g.monsterAt(p.x, p.y))!;
    Object.assign(g.run.player, off);
    for (const m of g.run.monsters) m.aware = false;
    g.act({ type: 'move', dx: relic.x - off.x, dy: relic.y - off.y });
    expect(g.run.won).toBe(true);
    expect(f.relic).toBeNull();
    expect(g.run.cause).toMatch(/^recovered .+ on floor \d+$/);
  });

  it('Reach the bottom plays as before: the Heart wins', () => {
    const g = Game.start(createWorld(9, { almanac: 'goal:bottom' }));
    enter(g, g.world.heart!);
    expect(g.run.floor.relic).toBeUndefined();
    expect(g.warden()).toBeUndefined();
    Object.assign(g.run.player, g.run.floor.stairs);
    const n = g.run.depth;
    g.act({ type: 'descend' });
    expect(g.run.won).toBe(true);
    // Copy report 2026-12-09: no Ages in a world with a Goal.
    expect(g.run.cause).toBe(`reached the bottom on floor ${n}`);
    expect(g.run.log.map((l) => l.text)).toContain(`You reach the bottom, floor ${n}. The world is won.`);
    expect(g.run.log.some((l) => /Age/.test(l.text))).toBe(false);
  });

  it('the explorer bot finishes quest floors instead of standing on stairs that lead nowhere', () => {
    for (const goal of ['slay', 'relic'] as const) {
      let finished = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const g = Game.start(createWorld(seed, { almanac: `goal:${goal}` }));
        enter(g, g.world.heart!);
        // A strong hero, so the floor (not the fight) is what's tested. B-28: +12 still lost a
        // fight or two at random to an early crowd on floor 8, which says nothing about the quest.
        const p = g.run.player;
        p.str += 12;
        p.vit += 24;
        p.hp = g.stats.maxHp;
        const rng = new Rng(seed);
        for (let i = 0; i < 6000 && !g.run.over; i++) g.act(explorerAction(g, rng));
        if (g.run.won) finished++;
      }
      expect(finished, goal).toBeGreaterThanOrEqual(5);
    }
  });
});
