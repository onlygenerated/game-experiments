import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { boonOffer, DEFAULT_BATCH, equipHeir, DEFAULT_ORDERS, effects, findPatterns, makeWorld, playHeir, quotaFor, RUNGS, runBatch, score, toExplorer, withUnlocks, type HeirResult } from '../sim/batch.ts';
import { explorerAction } from './bot.ts';

const heir = (index: number, depth: number, extra: Partial<HeirResult> = {}): HeirResult => ({
  index, seed: index, depth, won: false, cause: 'slain by a rat', foe: 'rat', level: 1, kills: 0, turns: 0, potions: 1, rules: 0, rulesAtStart: 0, lastHabit: 'fight', habits: {}, ...extra,
});

describe('batch scoring', () => {
  it('counts heirs deeper than the quota depth, and the Heart always passes', () => {
    const rs = [heir(0, 11), heir(1, 10), heir(2, 9, { won: true, foe: null, cause: 'reached the Heart' })];
    const s = score(rs, { count: 2, depth: 10 });
    expect(s.passed).toBe(2);
    expect(s.ok).toBe(true);
    expect(score(rs, { count: 3, depth: 10 }).ok).toBe(false);
  });

  it('finds triplets, nemesis, staircase, abstainer, hearthbound and full house', () => {
    const rs = [
      heir(0, 5, { foe: 'goblin' }), heir(1, 5, { foe: 'goblin' }), heir(2, 5, { foe: 'goblin' }), heir(3, 7, { foe: 'goblin' }),
      heir(4, 8, { foe: 'bat' }), heir(5, 9, { foe: 'bat', potions: 0 }),
      heir(6, 12, { won: true, foe: null }), heir(7, 12, { won: true, foe: null }), heir(8, 14, { won: true, foe: null }),
    ];
    const ids = findPatterns(rs, { count: 1, depth: 8 }).map((p) => p.id);
    expect(ids).toContain('triplets');
    expect(ids).toContain('nemesis');
    expect(ids).toContain('staircase'); // 5,7,8,9,12 then 12 breaks it
    expect(ids).toContain('abstainer');
    expect(ids).toContain('hearthbound');
    expect(ids).not.toContain('fullhouse');
    expect(findPatterns(rs, { count: 1, depth: 4 }).map((p) => p.id)).toContain('fullhouse');
  });

  it('only counts heirs who fell toward triplets, not ones who reached the Heart', () => {
    const rs = [heir(0, 12, { won: true, foe: null }), heir(1, 12, { won: true, foe: null }), heir(2, 12, { won: true, foe: null })];
    expect(findPatterns(rs, { count: 1, depth: 20 }).map((p) => p.id)).not.toContain('triplets');
  });
});

describe('orders', () => {
  it("default Orders play exactly like the explorer bot, so the probe's numbers still hold", () => {
    const o = { ...DEFAULT_BATCH, maxDepth: 4 };
    const r = playHeir(makeWorld(3, o), 0, 3, DEFAULT_ORDERS, o);
    const g = Game.start(makeWorld(3, o));
    const rng = new Rng(3);
    for (let i = 0; i < 600 * 4 && !g.run.over && g.run.depth <= 4; i++) g.act(explorerAction(g, rng));
    expect(r.turns).toBe(g.run.turn);
    expect(r.depth).toBe(Math.min(g.run.depth, 5));
    expect(toExplorer(DEFAULT_ORDERS).diveFrom).toBe(Infinity);
  });

  it('diving from depth 1 skips rooms and gets down faster', () => {
    const o = { ...DEFAULT_BATCH, maxDepth: 3 };
    const slow = playHeir(makeWorld(5, o), 0, 5, DEFAULT_ORDERS, o);
    const fast = playHeir(makeWorld(5, o), 0, 5, { ...DEFAULT_ORDERS, diveFrom: 1 }, o);
    expect(fast.habits.dive ?? 0).toBeGreaterThan(0);
    if (!slow.won && !fast.won && slow.depth === fast.depth) expect(fast.turns).toBeLessThan(slow.turns);
  });
});

describe('expeditions and Boons', () => {
  it('quotas climb rung by rung and keep climbing past the table', () => {
    expect(quotaFor(1)).toEqual({ count: 3, depth: 6 });
    const last = quotaFor(RUNGS.length);
    expect(quotaFor(RUNGS.length + 2).depth).toBe(last.depth + 2);
  });

  it('locked Orders play the explorer way until a Boon unlocks them', () => {
    const mine = { ...DEFAULT_ORDERS, fleeBelow: 0.3, diveFrom: 4, levelStat: 'vit' as const, healBelow: 0.6 };
    const locked = withUnlocks(mine, effects([]).unlocked);
    expect(locked).toMatchObject({ fleeBelow: 0, diveFrom: 99, levelStat: 'random', healBelow: 0.6 });
    expect(withUnlocks(mine, effects(['retreat']).unlocked).fleeBelow).toBe(0.3);
  });

  it('Boons stack into the world and the heirs', () => {
    const fx = effects(['heirloom', 'heirloom', 'extra', 'stocked', 'thinned', 'hardy']);
    expect(fx).toMatchObject({ heirs: 1, potions: 2, vit: 2, almanac: { potion: 30, density: 0.85 } });
    const o = { ...DEFAULT_BATCH, maxDepth: 2 };
    const world = makeWorld(9, o, fx.almanac);
    expect(world.almanac?.potion).toBe(30);
    const g = Game.start(world);
    expect(g.run.player.inventory.length).toBe(0);
  });

  it('offers three different Boons, never a one-off already taken', () => {
    const offer = boonOffer(['retreat', 'dive'], 4);
    expect(offer).toHaveLength(3);
    expect(new Set(offer).size).toBe(3);
    expect(offer).not.toContain('retreat');
    expect(offer).not.toContain('dive');
  });

  it('heirloom potions are in the pack and hardy blood raises VIT when the heir sets out', () => {
    const g = Game.start(makeWorld(2, DEFAULT_BATCH));
    const vit = g.run.player.vit;
    equipHeir(g, effects(['heirloom', 'heirloom', 'hardy']));
    expect(g.run.player.inventory.filter((i) => i.kind === 'potion')).toHaveLength(2);
    expect(g.run.player.vit).toBe(vit + 2);
  });

  it('an eleventh heir joins the batch', async () => {
    const rs = await runBatch(2, DEFAULT_ORDERS, { ...DEFAULT_BATCH, heirs: 1, maxDepth: 1 }, undefined, undefined, ['extra']);
    expect(rs).toHaveLength(2);
    expect(rs[0].rulesAtStart).toBe(0);
  });
});
