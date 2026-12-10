/** Bet 026 (I-26): hidden scales become known as heroes run into things. */
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../engine/balance.ts';
import { isKnown, learn, loreView, ownScales, reveal, teachersOf, type Lore } from '../rules/lore.ts';
import { makeItem } from '../engine/content.ts';
import { SCROLLS } from '../engine/scrolls.ts';
import { rollModel, SCALE_IDS } from '../rules/world-model.ts';
import { loreFrom, loreLearned } from '../copy/lore-text.ts';
import { Game } from '../engine/game.ts';
import { createWorld } from '../engine/world.ts';

const L = BALANCE.lore;
const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);
const kill = (g: Game, m: unknown) => (g as unknown as { kill(m: unknown): void }).kill(m);

describe('lore', () => {
  it('starts with nothing known', () => {
    expect(loreView(rollModel(1), undefined, 1).every((k) => k.state === 'unknown')).toBe(true);
  });

  it('every scale has something that teaches it besides levels', () => {
    for (const s of SCALE_IDS) {
      expect(teachersOf(s).length).toBeGreaterThan(0);
      expect(loreFrom(s)).toMatch(/^Learned from \w/);
    }
  });

  it('a range always holds the real value and only narrows', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const m = rollModel(seed);
      const lore: Lore = {};
      const width: Record<string, number> = Object.fromEntries(SCALE_IDS.map((s) => [s, 101]));
      for (let step = 1; step < L.need; step++) {
        learn(lore, 'level');
        for (const k of loreView(m, lore, seed)) {
          if (k.state !== 'range') continue;
          const v = m.scales[k.scale];
          expect(k.lo).toBeLessThanOrEqual(v);
          expect(k.hi).toBeGreaterThanOrEqual(v);
          expect(k.hi - k.lo).toBeLessThanOrEqual(width[k.scale]);
          width[k.scale] = k.hi - k.lo;
        }
      }
      learn(lore, 'level');
      expect(loreView(m, lore, seed).every((k) => k.state === 'known' && k.value === m.scales[k.scale])).toBe(true);
    }
  });

  it('kills teach Toughness, not Food; food seen teaches Food', () => {
    const lore: Lore = {};
    learn(lore, 'kill', undefined, 3);
    expect(lore.toughness).toBeCloseTo(3 * L.teach.kill.toughness);
    expect(lore.food).toBeUndefined();
    learn(lore, 'food');
    expect(lore.food).toBe(L.teach.food.food);
  });

  it('a character learns the scales they care about faster', () => {
    const own = ownScales('lamplighter');
    expect(own).toContain('light');
    const a: Lore = {};
    const b: Lore = {};
    learn(a, 'floor', 'lamplighter');
    learn(b, 'floor', 'fighter');
    expect(a.light).toBe(L.teach.floor.light * L.own);
    expect(b.ramp).toBe(L.teach.floor.ramp);
  });

  it('many small credits add up exactly and stop at known, once', () => {
    const lore: Lore = {};
    let known: string[] = [];
    for (let i = 0; i < 40; i++) known = known.concat(learn(lore, 'monster'));
    expect(lore.density).toBe(L.need);
    expect(known.filter((s) => s === 'density')).toHaveLength(1);
  });

  it('says what was learned in plain numbers', () => {
    expect(loreLearned('light', 12)).toBe("This world's Light is known now: 12 (Dark).");
    expect(loreLearned('light', 53)).toBe("This world's Light is known now: 53 (normal).");
  });

  it('in play: floors, sights and kills feed the world', () => {
    const g = Game.start(createWorld(31));
    g.chooseCharacter('lamplighter');
    enter(g, 2);
    const lore = g.world.lore!;
    expect(lore.light).toBe(L.teach.floor.light * L.own);
    // Things in sight on arrival were counted once, and stay counted.
    const d = lore.density ?? 0;
    g.refreshVision();
    expect(lore.density ?? 0).toBe(d);
    const m = g.run.monsters.find((x) => !x.boss)!;
    const tough = lore.toughness ?? 0;
    kill(g, m);
    expect(lore.toughness).toBeGreaterThan(tough);
    enter(g, 3);
    expect(isKnown(lore, 'light')).toBe(false);
    enter(g, 4);
    expect(isKnown(lore, 'light')).toBe(true);
    expect(g.run.log.some((l) => /Light is known now/.test(l.text))).toBe(true);
  });
});

describe('Scroll of Insight', () => {
  it('names the least-known scales outright, then nothing once all are known', () => {
    const lore: Lore = { density: 4, light: 1 };
    const first = reveal(lore, 2, 7);
    expect(first).toHaveLength(2);
    expect(first).not.toContain('density');
    expect(first.every((s) => isKnown(lore, s))).toBe(true);
    for (let i = 0; i < 10; i++) reveal(lore, 2, 7);
    expect(SCALE_IDS.every((s) => isKnown(lore, s))).toBe(true);
    expect(reveal(lore, 2, 7)).toEqual([]);
  });

  it('in play: reading it logs the scales it names', () => {
    const g = Game.start(createWorld(31));
    g.chooseCharacter('fighter');
    const scroll = makeItem('scroll', 2, g.genCtx('t'));
    Object.assign(scroll, { key: 'scroll:insight', scroll: 'insight' });
    g.run.player.inventory.push(scroll);
    g.act({ type: 'use', id: scroll.id });
    expect(g.run.log.filter((l) => /is known now/.test(l.text))).toHaveLength(SCROLLS.insight);
    expect(g.scrollKnown('insight')).toBe(true);
  });
});
