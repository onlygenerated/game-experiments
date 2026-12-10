import { describe, expect, it } from 'vitest';
import { Game, outlevelled, xpNeeded } from '../engine/game.ts';
import { BALANCE } from '../engine/balance.ts';
import { deeperFor, partyLevel, Pool, POOL } from '../engine/pool.ts';
import { createWorld, memoryKV } from '../engine/world.ts';
import { withModelOverrides, rollModel } from '../rules/world-model.ts';

describe('I-36 world pool', () => {
  it('a first visit gets three offers spread around the party level', () => {
    const pool = new Pool(memoryKV());
    const offers = pool.offers(4, 123);
    expect(offers).toHaveLength(POOL.starting);
    const ds = offers.map((o) => o.difficulty);
    expect(new Set(ds).size).toBe(3);
    for (const d of ds) expect(d).toBeGreaterThanOrEqual(3), expect(d).toBeLessThanOrEqual(6);
    // The same board on the next look.
    expect(pool.offers(9, 999)).toEqual(offers);
  });

  it('difficulty never drops below 1', () => {
    for (let seed = 1; seed < 40; seed++) for (const o of new Pool(memoryKV()).offers(1, seed)) expect(o.difficulty).toBeGreaterThanOrEqual(1);
  });

  it('taking an offer removes it; a won world adds two, another ending adds one', () => {
    const pool = new Pool(memoryKV());
    const [a, b] = pool.offers(1, 7);
    expect(pool.take(a.id, 'wA')?.seed).toBe(a.seed);
    expect(pool.offers()).toHaveLength(2);
    expect(pool.follows('wA')).toBe(true);
    expect(pool.take(b.id, 'wB')).not.toBeNull();
    expect(pool.offers()).toHaveLength(1);
    expect(pool.ended('wA', true, 3)).toBe(POOL.perWin);
    expect(pool.ended('wA', true, 3)).toBe(0); // counts once
    expect(pool.follows('wA')).toBe(false);
    expect(pool.ended('wB', false, 3)).toBe(POOL.perEnd);
    expect(pool.offers()).toHaveLength(4);
    // A world never taken from the board adds nothing.
    expect(pool.ended('wOther', true, 3)).toBe(0);
  });

  it('the board never empties and never passes its cap', () => {
    const pool = new Pool(memoryKV());
    for (let i = 0; i < 6; i++) {
      const [o] = pool.offers(2, 5);
      pool.take(o.id, `w${i}`);
      expect(pool.offers().length).toBeGreaterThanOrEqual(POOL.min);
    }
    for (let i = 0; i < 6; i++) pool.ended(`w${i}`, true, 2);
    expect(pool.offers()).toHaveLength(POOL.max);
  });

  it('an offer given back returns to the board', () => {
    const pool = new Pool(memoryKV());
    const [a] = pool.offers(1, 3);
    pool.take(a.id, 'wA');
    pool.giveBack(a, 'wA');
    expect(pool.offers().some((o) => o.id === a.id)).toBe(true);
    expect(pool.follows('wA')).toBe(false);
  });

  it('party level is the rounded average of living heroes', () => {
    expect(partyLevel([])).toBe(1);
    expect(partyLevel([1, 1, 1, 7])).toBe(3);
    expect(partyLevel([2, 3])).toBe(3);
  });
});

describe('I-28 difficulty and the steeper XP curve', () => {
  it('difficulty makes foes deeper, one floor a step', () => {
    expect(deeperFor(undefined)).toBe(0);
    expect(deeperFor(1)).toBe(0);
    expect(deeperFor(4)).toBe(3);
  });

  it('a world made from an offer carries its difficulty; difficulty 1 is today\'s world', () => {
    expect(createWorld(11, { difficulty: 4 }).model?.difficulty).toBe(4);
    expect(createWorld(11, { difficulty: 1 }).model?.difficulty).toBeUndefined();
    expect(createWorld(11, { difficulty: 1 })).toEqual({ ...createWorld(11), created: expect.any(Number) });
    expect(withModelOverrides(rollModel(3), 'difficulty:5').difficulty).toBe(5);
  });

  it('floor 1 foes in a difficulty-4 world are as strong as floor-4 foes, and worth more', () => {
    const easy = Game.start(createWorld(21), true);
    const hard = Game.start(createWorld(21, { difficulty: 4 }), true);
    const sum = (g: Game, k: 'maxHp' | 'xp') => g.run.monsters.reduce((a, m) => a + m[k], 0) / Math.max(1, g.run.monsters.length);
    expect(sum(hard, 'xp')).toBeGreaterThan(sum(easy, 'xp'));
    expect(sum(hard, 'maxHp')).toBeGreaterThan(sum(easy, 'maxHp'));
    for (const m of hard.run.monsters) expect(m.lvl).toBeGreaterThanOrEqual(4);
  });

  it('levels cost more XP than before', () => {
    const g = Game.start(createWorld(1), true);
    expect(BALANCE.growth.xpExp).toBeGreaterThan(1.65);
    // Level 8 costs about 4^2.3 times what level 2 does (4^1.65 before).
    expect(xpNeeded(8, g.ctx) / xpNeeded(2, g.ctx)).toBeGreaterThan(4 ** 2.2);
  });

  it('foes below the hero\'s level give less XP, never under the floor', () => {
    expect(outlevelled(3, 5)).toBe(1);
    expect(outlevelled(5, 5)).toBe(1);
    expect(outlevelled(6, 5)).toBeCloseTo(0.8);
    expect(outlevelled(20, 1)).toBe(BALANCE.growth.outlevelledMin);
    expect(outlevelled(9, undefined)).toBe(1);
  });
});

describe('I-36 the board on home (ManyWorlds)', () => {
  it('a world kept from an offer carries its difficulty, and its win adds two offers', async () => {
    const { ManyWorlds } = await import('../ui/many-worlds.ts');
    const { Store } = await import('../engine/world.ts');
    const kv = memoryKV();
    let t = 0;
    const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
    many.load();
    expect(many.partyLevel()).toBe(1);
    const [o] = many.offers();
    expect(many.offers()).toHaveLength(3);
    const w = many.createFromOffer(o);
    expect(w.model?.difficulty ?? 1).toBe(o.difficulty);
    many.takeOffer(o.id, w.id);
    expect(many.offers()).toHaveLength(2);
    const g = Game.start(w, true);
    g.chooseCharacter('fighter');
    const run = g.snapshot();
    run.over = true;
    run.won = true;
    many.store.saveRun(run);
    expect(many.offers()).toHaveLength(4);
    expect(many.offers()).toHaveLength(4); // counted once
  });
});
