/** Bet 026 slice 2 (I-26): hidden scales become known as heroes explore. */
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../engine/balance.ts';
import { isKnown, learnFloor, learnLevel, loreView, ownScales, type Lore } from '../rules/lore.ts';
import { rollModel, SCALE_IDS } from '../rules/world-model.ts';
import { loreLearned } from '../copy/lore-text.ts';
import { Game } from '../engine/game.ts';
import { createWorld } from '../engine/world.ts';

const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);

const need = BALANCE.lore.need;

describe('lore', () => {
  it('starts with nothing known', () => {
    const v = loreView(rollModel(1), undefined, 1);
    expect(v.every((k) => k.state === 'unknown')).toBe(true);
  });

  it('a range always holds the real value and narrows with every step', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const m = rollModel(seed);
      const lore: Lore = {};
      const width: Record<string, number> = Object.fromEntries(SCALE_IDS.map((s) => [s, 101]));
      for (let step = 1; step < need; step++) {
        learnFloor(lore, undefined);
        for (const k of loreView(m, lore, seed)) {
          expect(k.state).toBe('range');
          if (k.state !== 'range') continue;
          const v = m.scales[k.scale];
          expect(k.lo).toBeLessThanOrEqual(v);
          expect(k.hi).toBeGreaterThanOrEqual(v);
          expect(k.hi - k.lo).toBeLessThanOrEqual(width[k.scale]);
          width[k.scale] = k.hi - k.lo;
        }
      }
      expect(learnFloor(lore, undefined)).toHaveLength(SCALE_IDS.length);
      expect(loreView(m, lore, seed).every((k) => k.state === 'known' && k.value === m.scales[k.scale])).toBe(true);
    }
  });

  it("a character learns the scales they care about faster", () => {
    const lore: Lore = {};
    const own = ownScales('lamplighter');
    expect(own).toContain('light');
    const steps = Math.ceil(need / (BALANCE.lore.floor + BALANCE.lore.own));
    let learned: string[] = [];
    for (let i = 0; i < steps; i++) learned = learned.concat(learnFloor(lore, 'lamplighter'));
    expect(learned.sort()).toEqual([...own].sort());
    expect(isKnown(lore, 'density')).toBe(false);
  });

  it('a level gained counts for every scale, and nothing goes past known', () => {
    const lore: Lore = {};
    for (let i = 0; i < need + 3; i++) learnLevel(lore);
    expect(SCALE_IDS.every((s) => lore[s] === need)).toBe(true);
    expect(learnLevel(lore)).toEqual([]);
  });

  it('says what was learned in plain numbers', () => {
    expect(loreLearned('light', 12)).toBe("This world's Light is known now: 12 (Dark).");
  });

  it('in play: floor 1 teaches nothing, each new floor below does, for the world', () => {
    const g = Game.start(createWorld(31));
    g.chooseCharacter('lamplighter');
    expect(g.world.lore ?? {}).toEqual({});
    enter(g, 2);
    expect(g.world.lore!.density).toBe(BALANCE.lore.floor);
    expect(g.world.lore!.light).toBe(BALANCE.lore.floor + BALANCE.lore.own);
    enter(g, 3);
    enter(g, 4);
    expect(isKnown(g.world.lore, 'light')).toBe(true);
    expect(g.run.log.some((l) => /Light is known now/.test(l.text))).toBe(true);
  });
});
