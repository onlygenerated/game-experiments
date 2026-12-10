import { THROWING } from '../engine/throwing.ts';
import { MAGIC, RANGED } from '../engine/ranged.ts';
import { SCROLLS } from '../engine/scrolls.ts';
import { describe, expect, it } from 'vitest';
import { NEUTRAL } from '../engine/almanac.ts';
import { BALANCE as B } from '../engine/balance.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import type { World } from '../engine/types.ts';
import { createWorld, memoryKV, Store, worldOptsFromUrl } from '../engine/world.ts';
import { CHARACTER_IDS, fitOf } from '../rules/characters.ts';
import { DIAL, dial, type DialRule } from '../rules/dials.ts';
import { ctxOf } from '../rules/rules.ts';
import {
  almanacOf,
  centreOf,
  FAMILY_IDS,
  GOAL_IDS,
  neutralModel,
  POTION_IDS,
  rollModel,
  SCALE_IDS,
  withModelOverrides,
  worldSheet,
} from '../rules/world-model.ts';
import { worldCard, worldLines } from '../copy/world-text.ts';
import { botAction } from './bot.ts';
import { RESCUE } from '../engine/rescue.ts';

describe('world variables (bet 008)', () => {
  it('new worlds are made of variables: every rule on at level 2, no hidden variants', () => {
    const w = createWorld(7);
    expect(w.model).toBeDefined();
    expect(w.rulebook).toBe(true);
    expect(w.dials).toBe(false);
    expect(Object.values(w.levels!).every((l) => l === 2)).toBe(true);
    expect(Object.values(w.variants).every((v) => v === 'base')).toBe(true);
    expect(w.rules).toContain('hunger');
    expect(w.rules).toContain('darkness');
    expect(worldOptsFromUrl('?seed=3').opts.rulebook).toBeUndefined();
  });

  it('rolls from the seed alone: same seed, same world; every value in 0-100', () => {
    expect(rollModel(42)).toEqual(rollModel(42));
    const seen = new Set<string>();
    for (let s = 1; s < 200; s++) {
      const m = rollModel(s);
      seen.add(m.descriptors.setting);
      for (const v of [...Object.values(m.scales), ...Object.values(m.families), ...Object.values(m.potions)]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
      expect(GOAL_IDS).toContain(m.descriptors.goal);
      expect(m.flags.length).toBeLessThanOrEqual(1);
    }
    expect(seen.size).toBe(5);
  });

  it('descriptors tilt the rolls: the ruling family is usually the commonest; crypts are darker than fortresses', () => {
    let ruled = 0;
    let crypt = 0;
    let fort = 0;
    let nc = 0;
    let nf = 0;
    for (let s = 1; s < 400; s++) {
      const m = rollModel(s);
      const top = FAMILY_IDS.reduce((a, b) => (m.families[b] > m.families[a] ? b : a));
      if (top === m.descriptors.family) ruled++;
      if (m.descriptors.setting === 'crypt') (crypt += m.scales.light), nc++;
      if (m.descriptors.setting === 'fortress') (fort += m.scales.light), nf++;
    }
    expect(ruled / 399).toBeGreaterThan(0.75);
    expect(crypt / nc).toBeLessThan(fort / nf - 20);
    expect(centreOf({ setting: 'crypt', family: 'slime' }, 'light')).toBe(20);
  });

  it('at 50, every scale gives level 2 numbers exactly, and the almanac is today\'s', () => {
    const ctx = { rules: new Set<never>(), model: neutralModel() };
    for (const id of Object.keys(DIAL) as DialRule[]) expect(dial(ctx, id)).toEqual(DIAL[id][2]);
    const a = almanacOf(neutralModel());
    for (const k of ['weapon', 'armor', 'potion', 'food', 'items', 'density', 'rat', 'bat', 'goblin', 'slime'] as const) expect(a[k]).toBe(NEUTRAL[k]);
  });

  it('a world with every scale at 50 (Healing its only potion) plays exactly like one without variables', () => {
    // Healing restores 40% of max HP but never less than today's flat 8: the same while max HP is 20 or less.
    const trace = (w: World) => {
      const g = Game.start(w, true);
      const rng = new Rng(9);
      const out: string[] = [];
      // Floor 3 holds a boss in a world of variables only (bet 010): compare the floors above it.
      for (let i = 0; i < 1200 && !g.run.over && g.stats.maxHp <= 20 && g.run.depth < B.bosses.every; i++) {
        g.act(botAction(g, rng));
        const p = g.run.player;
        if (g.run.depth >= B.bosses.every) break;
        out.push(`${g.run.turn},${g.run.depth},${p.x},${p.y},${p.hp},${g.run.monsters.map((m) => m.hp).join('/')}`);
      }
      return out;
    };
    const healingOnly = withModelOverrides(neutralModel(), 'potion:speed:0,potion:detection:0,potion:juice:0,potion:experience:0,potion:might:0,potion:stoneskin:0,potion:regeneration:0');
    // Bet 011's special rooms and rare items are new content, not a scale: switch them off for this comparison.
    const special = B.special as { chance: number };
    const rare = B.rare as { chance: number };
    const was = [special.chance, rare.chance];
    special.chance = rare.chance = 0;
    // Bet 015's scrolls too.
    const scrollsWere = SCROLLS.perFloor;
    SCROLLS.perFloor = [0, 0];
    // Bet 017's bows too.
    const bowsWere = [RANGED.firstFloor, RANGED.perFloor, MAGIC.secondFloor] as const;
    RANGED.firstFloor = MAGIC.secondFloor = false;
    RANGED.perFloor = 0;
    // Bet 021's throwing piles too.
    const thrownWere = [THROWING.firstFloor, THROWING.perFloor] as const;
    THROWING.firstFloor = false;
    THROWING.perFloor = 0;
    // Bet 030's looters too.
    const looterShare = RESCUE.share;
    RESCUE.share = 0;
    try {
      for (const seed of [3, 8]) {
        const base = createWorld(seed, { almanac: 'layout:rooms' });
        const neutral = { ...base, model: healingOnly, almanac: almanacOf(healingOnly) };
        const none = { ...base, model: undefined, almanac: undefined };
        const a = trace(neutral);
        expect(a.length).toBeGreaterThan(100);
        expect(a).toEqual(trace(none));
      }
    } finally {
      [special.chance, rare.chance] = was;
      SCROLLS.perFloor = scrollsWere;
      [RANGED.firstFloor, RANGED.perFloor, MAGIC.secondFloor] = bowsWere;
      [THROWING.firstFloor, THROWING.perFloor] = thrownWere;
      RESCUE.share = looterShare;
    }
  });

  it('scales move the game: Light sets sight, Toughness foe HP, Density foe count', () => {
    const at = (o: string) => {
      const w = createWorld(12, { almanac: `layout:rooms,${o}` });
      return Game.start(w, true);
    };
    expect(at('light:0').stats.sight).toBeLessThan(at('light:100').stats.sight);
    const hp = (g: Game) => g.run.monsters.reduce((s, m) => s + m.maxHp, 0) / Math.max(1, g.run.monsters.length);
    expect(hp(at('toughness:100,density:50'))).toBeGreaterThan(hp(at('toughness:0,density:50')));
    let few = 0;
    let many = 0;
    for (const s of [1, 2, 3, 4, 5, 6]) {
      few += Game.start(createWorld(s, { almanac: 'layout:rooms,density:0' }), true).run.monsters.length;
      many += Game.start(createWorld(s, { almanac: 'layout:rooms,density:100' }), true).run.monsters.length;
    }
    expect(many).toBeGreaterThan(few * 2);
  });

  it('URL overrides set scales, shares and descriptors', () => {
    const m = withModelOverrides(neutralModel(), 'light:10,setting:crypt,family:goblin,family:bat:80,potion:speed:90,bogus:3');
    expect(m.scales.light).toBe(10);
    expect(m.descriptors.setting).toBe('crypt');
    expect(m.descriptors.family).toBe('goblin');
    expect(m.families.bat).toBe(80);
    expect(m.potions.speed).toBe(90);
    const w = createWorld(4, { almanac: 'layout:caverns' });
    expect(Game.start(w, true).run.floor.caverns).toBe(true);
  });

  it('the world card lists every descriptor, scale, share and flag with words', () => {
    const m = withModelOverrides(rollModel(5), 'light:10,density:90');
    const c = worldCard(m);
    expect(c.descriptors.map((d) => d.key)).toEqual(['setting', 'family', 'layout', 'goal']);
    expect(c.scales.map((s) => s.id)).toEqual([...SCALE_IDS]);
    expect(c.families).toHaveLength(4);
    expect(c.potions.map((p) => p.id)).toEqual([...POTION_IDS]);
    expect(c.scales.find((s) => s.id === 'light')).toMatchObject({ value: 10, outlier: 'low', name: 'Light', low: 'Dark', high: 'Bright' });
    expect(c.scales.find((s) => s.id === 'density')!.outlier).toBe('high');
    const parts = worldSheet(m).potions.reduce((s, p) => s + p.part, 0);
    expect(parts).toBeCloseTo(1, 6);
    for (const s of c.scales) expect(s.does).not.toMatch(/half|twice|double/i);
    expect(worldLines(m)[1]).toMatch(/Light 10 \(Dark\)/);
  });

  it('characters read the scales: the same world rates them differently', () => {
    let differ = 0;
    for (let s = 1; s <= 40; s++) {
      const ctx = ctxOf(createWorld(s));
      if (new Set(CHARACTER_IDS.map((id) => fitOf(id, ctx).verdict)).size > 1) differ++;
    }
    expect(differ).toBeGreaterThan(20);
  });

  it('opening the store drops every world saved before variables, and their runs', () => {
    const kv = memoryKV();
    kv.setItem('unfolding.worlds.v1', JSON.stringify([{ id: 'wold' }]));
    kv.setItem('unfolding.run.v1.wold', '{}');
    const store = new Store(kv);
    expect(store.worlds()).toEqual([]);
    expect(kv.getItem('unfolding.worlds.v1')).toBeNull();
    expect(kv.getItem('unfolding.run.v1.wold')).toBeNull();
    const w = createWorld(3);
    store.saveWorld(w);
    expect(new Store(kv).world(w.id)?.model).toEqual(w.model);
  });
});
