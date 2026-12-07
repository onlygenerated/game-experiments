import { describe, expect, it } from 'vitest';
import { rollRulebook } from '../engine/almanac.ts';
import { Game } from '../engine/game.ts';
import type { RuleId } from '../engine/types.ts';
import { createWorld, openRulebook, worldOptsFromUrl } from '../engine/world.ts';
import { DIALLED } from '../rules/dials.ts';
import { RULES } from '../rules/rules.ts';

describe('full rulebook from the start (bet 003)', () => {
  it('is the default for new worlds; ?rulebook=0 gives the old bare start', () => {
    const w = createWorld(5);
    expect(w.rulebook).toBe(true);
    expect(w.dials).toBe(true);
    expect(w.rules.length).toBeGreaterThanOrEqual(12);
    const old = createWorld(5, { rulebook: false });
    expect(old.rulebook).toBeUndefined();
    expect(old.rules).toEqual([]);
    expect(worldOptsFromUrl('?rulebook=0').opts.rulebook).toBe(false);
    expect(worldOptsFromUrl('?seed=3').opts.rulebook).toBeUndefined();
  });

  it('every dialled rule has a level; two are Strong; peril and bestiary are always in', () => {
    for (let s = 1; s < 200; s++) {
      const book = rollRulebook(s);
      expect(Object.keys(book).sort()).toEqual([...DIALLED].sort());
      expect(DIALLED.filter((r) => book[r] === 3)).toHaveLength(2);
      expect(Object.values(book).filter((l) => l === 0).length).toBeLessThanOrEqual(1);
      expect(book.peril).toBeGreaterThan(0);
      expect(book.bestiary).toBeGreaterThan(0);
      expect(book.bestiary).toBeLessThan(3);
    }
  });

  it('same seed, same book; different seeds, different books', () => {
    expect(rollRulebook(42)).toEqual(rollRulebook(42));
    const books = new Set([1, 2, 3, 4, 5, 6].map((s) => JSON.stringify(rollRulebook(s))));
    expect(books.size).toBeGreaterThan(4);
  });

  it('opens with prerequisites honoured; an absent rule stays out', () => {
    const open = openRulebook({ ...rollRulebook(9), weight: 0, darkness: 3 });
    expect(open.rules).not.toContain('weight');
    expect(open.levels!.darkness).toBe(3);
    for (const r of open.rules) for (const p of RULES[r].prereqs) expect(open.rules).toContain(p);
    expect(open.rules).toContain('halls');
    expect(open.rules).toContain('arms');
  });

  it('URL overrides pin a level in the book (almanac=hunger:4)', () => {
    const w = createWorld(11, { almanac: 'hunger:4,weight:0' });
    expect(w.levels!.hunger).toBe(4);
    expect(w.rules).not.toContain('weight' as RuleId);
  });

  it('floor 1 is a full floor with foes, and the opening story reads out the book', () => {
    const w = createWorld(21);
    const g = Game.start(w, true);
    expect(g.run.depth).toBe(1);
    expect(g.run.monsters.length).toBeGreaterThan(0);
    const story = g.events.find((e) => e.type === 'story') as { lines: string[] } | undefined;
    expect(story).toBeDefined();
    const lines = g.rulebookLines();
    expect(lines.length).toBeGreaterThanOrEqual(11);
    // Strongest first.
    expect(lines[0]).toContain('Strong');
    for (const l of lines) expect(story!.lines).toContain(l);
  });

  it('a rulebook world has no shrines; the old start keeps them', () => {
    for (const s of [33, 34, 35]) {
      const g = Game.start(createWorld(s), true);
      for (let d = 1; d <= 4; d++) {
        expect(g.run.floor.shrine).toBeNull();
        (g as unknown as { enterFloor(d: number): void }).enterFloor(d + 1);
      }
    }
    expect(Game.start(createWorld(33, { rulebook: false }), true).run.floor.shrine).not.toBeNull();
  });
});
