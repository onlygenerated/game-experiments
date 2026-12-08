import { describe, expect, it } from 'vitest';
import { ALMANAC_LINES, formatAlmanac, NEUTRAL, parseAlmanac, rollAlmanac } from '../engine/almanac.ts';
import { generateLayout } from '../engine/dungeon.ts';
import { monsterCount } from '../engine/content.ts';
import { Game } from '../engine/game.ts';
import type { RuleId, World } from '../engine/types.ts';
import { CLASSIC_LOOK, createWorld, newWorld, worldOptsFromUrl } from '../engine/world.ts';
import { ctxOf, derive } from '../rules/rules.ts';
import { DIAL, DIAL_CATALOGUE, DIALLED, levelOf } from '../rules/dials.ts';
import { DIAL_WORDS } from '../theme/dials-text.ts';

const ALL: RuleId[] = ['halls', 'peril', 'things', 'growth', 'arms', 'durability', 'weight', 'elements', 'darkness', 'hunger', 'arcana', 'commerce'];

function world(seed: number, rules: RuleId[], levels: Partial<Record<RuleId, number>> = {}, almanac?: string): World {
  const w = newWorld(seed, CLASSIC_LOOK, { almanac });
  w.rules = [...rules];
  w.levels = levels;
  // Base forms only, so the numbers below are the dials' own.
  for (const r of Object.keys(w.variants) as RuleId[]) w.variants[r] = 'base';
  return w;
}

const goDown = (g: Game) => {
  g.run.pending = null;
  g.run.player.x = g.run.floor.stairs.x;
  g.run.player.y = g.run.floor.stairs.y;
  g.act({ type: 'descend' });
};

describe('rule dials', () => {
  it('the design catalogue has 20 rules: 12 Starter, 7 Seeded, 1 Never', () => {
    const all = Object.values(DIAL_CATALOGUE);
    expect(all).toHaveLength(20);
    expect(all.filter((d) => d.start === 'starter')).toHaveLength(12);
    expect(all.filter((d) => d.start === 'seeded')).toHaveLength(7);
    expect(all.filter((d) => d.start === 'never')).toHaveLength(1);
    for (const id of DIALLED) expect(DIAL_CATALOGUE[id].built).toBe(true);
    for (const id of Object.keys(DIAL_CATALOGUE)) expect(DIAL_WORDS[id]?.name).toBeTruthy();
  });

  it('every dial has a row per level, and a rule that is not in the world is at 0', () => {
    for (const rows of Object.values(DIAL)) expect(rows).toHaveLength(5);
    const ctx = ctxOf(world(1, ['peril']));
    expect(levelOf(ctx, 'peril')).toBe(2);
    expect(levelOf(ctx, 'hunger')).toBe(0);
  });

  it('an explicit level 2 plays exactly like no level at all', () => {
    const levels = Object.fromEntries(ALL.map((r) => [r, 2]));
    const a = Game.start(world(31, ALL));
    const b = Game.start(world(31, ALL, levels));
    for (let i = 0; i < 300; i++) {
      for (const g of [a, b]) {
        if (g.run.pending) g.run.pending = null;
        g.act({ type: 'move', dx: [1, 0, -1, 0][i % 4], dy: [0, 1, 0, -1][i % 4] });
      }
    }
    expect(JSON.stringify(b.run)).toBe(JSON.stringify(a.run));
  });

  it('Darkness narrows sight as it rises; Weight at 4 makes gear over STR useless', () => {
    const p = Game.start(world(2, ALL)).run.player;
    const sight = [1, 2, 3, 4].map((lv) => derive(p, ctxOf(world(2, ALL, { darkness: lv }))).sight);
    expect(sight).toEqual([7, 5, 3, 1]);
    const heavy = { ...p, str: 3, weapon: { id: 1, kind: 'weapon' as const, name: 'Maul', atk: 10, weight: 8, element: null, dur: 50, maxDur: 50 } };
    const at2 = derive(heavy, ctxOf(world(2, ALL, { weight: 2 })));
    const at4 = derive(heavy, ctxOf(world(2, ALL, { weight: 4 })));
    expect(at2.attackCost).toBe(2);
    expect(at4.attack).toBeLessThan(at2.attack);
  });

  it('Peril and the almanac both scale how many foes a floor holds', () => {
    const f = generateLayout(5, 6);
    const n = (levels: Partial<Record<RuleId, number>>, alm?: string) => monsterCount(f, ctxOf(world(5, ['peril', 'halls'], levels, alm)));
    expect(n({ peril: 1 })).toBeLessThan(n({ peril: 2 }));
    expect(n({ peril: 3 })).toBeGreaterThan(n({ peril: 2 }));
    expect(n({ peril: 2 }, 'density:2')).toBeGreaterThan(n({ peril: 2 }));
    expect(n({ peril: 2 }, 'density:0')).toBe(0);
  });

  it('setLevel moves a dial, 0 takes a rule out, and a raise card heals', () => {
    const w = world(9, ['peril', 'halls', 'things', 'hunger']);
    w.dials = true;
    const g = Game.start(w);
    g.setLevel('hunger', 3);
    expect(g.level('hunger')).toBe(3);
    g.setLevel('hunger', 0);
    expect(g.has('hunger')).toBe(false);
    g.setLevel('hunger', 1);
    expect(g.has('hunger')).toBe(true);
    expect(g.level('hunger')).toBe(1);
    // A tuning card at a shrine.
    const sh = g.run.floor.shrine!;
    sh.tunes = [{ rule: 'peril', dir: 1 }];
    sh.offers = [];
    g.run.pending = { kind: 'shrine' };
    g.run.player.hp = 3;
    expect(g.act({ type: 'tune', rule: 'peril', dir: 1 })).toBe(true);
    expect(g.level('peril')).toBe(3);
    expect(g.run.player.hp).toBe(g.stats.maxHp);
    expect(sh.used).toBe(true);
  });
});

describe('dials worlds', () => {
  it('rules arrive at level 1, or at the starting rulebook level', () => {
    const w = createWorld(77, { dials: true, rulebook: false });
    expect(w.dials).toBe(true);
    expect(w.almanac!.start.peril).toBeGreaterThanOrEqual(1);
    w.almanac!.start = { peril: 3 };
    const g = Game.start(w);
    g.adopt('halls', 'shrine');
    g.adopt('peril', 'shrine');
    expect(g.level('peril')).toBe(3);
    expect(g.level('halls')).toBe(2); // not dialled
    g.adopt('things', 'shrine');
    expect(g.level('things')).toBe(1);
  });

  it('the sleeping world: starting rules arrive by themselves after the first floor', () => {
    const w = createWorld(78, { dials: true, rulebook: false });
    w.almanac!.start = { peril: 2, darkness: 3 };
    w.emergence = { ...w.emergence, peril: 1, darkness: 1 };
    const g = Game.start(w);
    expect(g.has('peril')).toBe(false);
    g.adopt('halls', 'shrine');
    goDown(g);
    expect(g.level('peril')).toBe(2);
    expect(g.level('darkness')).toBe(3);
  });

  it('shrines in a dials world offer raise and lower cards', () => {
    const w = createWorld(79, { dials: true, rulebook: false });
    w.rules = ['halls', 'peril', 'things'];
    w.levels = { peril: 2, things: 1 };
    const g = Game.start(w);
    const cards = g.tuneCards();
    expect(cards.some((c) => c.dir === 1)).toBe(true);
    expect(cards.filter((c) => c.dir === -1).every((c) => g.level(c.rule) > 1)).toBe(true);
  });

  it('pressure raises Peril every 6 floors past depth 6', () => {
    const w = createWorld(80, { dials: true, rulebook: false });
    w.rules = ['halls', 'peril'];
    w.levels = { peril: 1 };
    w.heart = 40;
    const g = Game.start(w);
    for (let d = 1; d < 12; d++) goDown(g);
    expect(g.run.depth).toBe(12);
    expect(g.level('peril')).toBe(2);
  });
});

describe('the almanac', () => {
  it('is rolled from the seed alone, inside its ranges', () => {
    expect(rollAlmanac(5)).toEqual(rollAlmanac(5));
    expect(rollAlmanac(5)).not.toEqual(rollAlmanac(6));
    for (let s = 1; s < 200; s++) {
      const a = rollAlmanac(s);
      for (const l of ALMANAC_LINES) {
        expect(a[l.key]).toBeGreaterThanOrEqual(l.lo - 1e-9);
        expect(a[l.key]).toBeLessThanOrEqual(l.hi + 1e-9);
      }
      expect(a.start.peril).toBeDefined();
      expect(Object.keys(a.start)).toHaveLength(3);
      expect(Object.values(a.start).filter((v) => v === 3).length).toBeLessThanOrEqual(1);
      expect(a.start.bestiary).toBeUndefined();
    }
  });

  it('parses and prints URL overrides', () => {
    const o = parseAlmanac('food:40,goblin:2,hunger:3,nonsense:5,traps:x');
    expect(o).toEqual({ food: 40, goblin: 2, start: { hunger: 3 } });
    expect(formatAlmanac({ ...NEUTRAL, food: 40, start: { hunger: 3 } })).toBe('food:40,hunger:3');
    const u = worldOptsFromUrl('?seed=123&almanac=food:40');
    expect(u.seed).toBe(123);
    expect(u.opts.almanac).toBe('food:40');
  });

  it('food:0 means no food; items:2 means more of everything', () => {
    const count = (alm: string, kind: string) => {
      let n = 0;
      for (let s = 1; s <= 6; s++) {
        const g = Game.start(world(s, ['halls', 'peril', 'things', 'hunger', 'arms'], {}, alm));
        n += g.run.items.filter((fi) => fi.item.kind === kind).length;
      }
      return n;
    };
    expect(count('food:0', 'food')).toBe(0);
    expect(count('items:2', 'potion')).toBeGreaterThan(count('items:1', 'potion'));
  });

  it('hazards:0 clears the stones; ember:1 makes every stone ember', () => {
    const none = generateLayout(3, 4, { halls: true, sprawl: false, almanac: { ...NEUTRAL, hazards: 0 } });
    expect(Object.keys(none.glimmer)).toHaveLength(0);
    const hot = generateLayout(3, 4, { halls: true, sprawl: false, almanac: { ...NEUTRAL, ember: 1 } });
    expect(Object.values(hot.glimmer).every((e) => e === 'ember')).toBe(true);
    // The layout itself never changes.
    expect(hot.tiles).toEqual(generateLayout(3, 4).tiles);
  });

  it('classic worlds: The Old Stone, Strike, rooms and turns', () => {
    for (let s = 1; s < 30; s++) {
      const w = createWorld(s);
      expect(w.genome.premise).toBe('old-stone');
      expect(w.genome.intrusions).toEqual([]);
      // A world of variables takes its space from its Layout (rooms or caverns).
      expect(w.genome.axioms).toMatchObject({ harm: 'strike', space: w.model!.descriptors.layout === 'caverns' ? 'caverns' : 'rooms', time: 'turns' });
      expect(createWorld(s, { rulebook: true }).genome.axioms).toMatchObject({ harm: 'strike', space: 'rooms', time: 'turns' });
    }
  });
});
