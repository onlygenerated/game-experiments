import { describe, expect, it } from 'vitest';
import { DEFAULT_BATCH, DEFAULT_ORDERS, effects, playHeir, quotaFor, type HeirResult } from '../sim/batch.ts';
import { heirsPerRung, newExpedition, nextHeirSeed, outlook, pickBoon, recordHeir, rungDone, startRung } from '../sim/expedition.ts';

const heir = (index: number, depth: number, extra: Partial<HeirResult> = {}): HeirResult => ({
  index, seed: index, depth, won: false, cause: 'slain by a rat', foe: 'rat', level: 1, kills: 0, turns: 0, potions: 1, rules: 0, rulesAtStart: 0, lastHabit: 'fight', habits: {}, ...extra,
});

describe('expedition in the game', () => {
  it('a rung makes one dungeon that every heir of the rung shares', () => {
    const x = newExpedition();
    const world = startRung(x, 42);
    expect(x.worldId).toBe(world.id);
    const fx = effects(x.boons);
    const a = playHeir(world, 0, nextHeirSeed(x), DEFAULT_ORDERS, { ...DEFAULT_BATCH, maxDepth: 3 }, fx);
    recordHeir(x, a, false);
    const b = playHeir(world, 1, nextHeirSeed(x), DEFAULT_ORDERS, { ...DEFAULT_BATCH, maxDepth: 3 }, fx);
    expect(world.generation).toBe(2);
    expect(b.rulesAtStart).toBe(a.rules);
  });

  it('a cleared rung offers Boons; picking one climbs a rung and needs a new dungeon', () => {
    const x = newExpedition();
    startRung(x, 1);
    const q = quotaFor(1);
    for (let i = 0; i < heirsPerRung(x); i++) recordHeir(x, heir(i, i < q.count ? q.depth + 1 : 2), i === 0);
    expect(rungDone(x)).toBe(true);
    expect(x.offer).toHaveLength(3);
    expect(x.log[0]).toMatchObject({ rung: 1, ok: true, passed: q.count, watched: 1 });
    expect(pickBoon(x, x.offer![0])).toBe(true);
    expect(x).toMatchObject({ rung: 2, worldId: null, results: [], offer: null });
    expect(x.boons).toHaveLength(1);
  });

  it('a missed quota ends the expedition', () => {
    const x = newExpedition();
    startRung(x, 1);
    for (let i = 0; i < 10; i++) recordHeir(x, heir(i, 2), false);
    expect(x.over).toBe(true);
    expect(x.offer).toBeNull();
  });

  it('knows when the quota can no longer be met', () => {
    const x = newExpedition();
    startRung(x, 1);
    for (let i = 0; i < 8; i++) recordHeir(x, heir(i, 2), false);
    expect(outlook(x)).toMatchObject({ need: 3, left: 2, possible: false });
  });

  it('an eleventh-heir Boon makes the rung one heir longer', () => {
    const x = newExpedition();
    x.boons = ['extra'];
    expect(heirsPerRung(x)).toBe(11);
  });
});
