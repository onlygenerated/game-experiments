import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../engine/balance.ts';
import { makeItem } from '../engine/content.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import type { Item } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { POTION_IDS, type PotionId } from '../rules/world-model.ts';
import { worldCard } from '../copy/world-text.ts';
import { explorerAction, potionAction } from './bot.ts';

/** Shares that make every potion in the world this one type. */
const only = (type: PotionId) => POTION_IDS.map((t) => `potion:${t}:${t === type ? 100 : 0}`).join(',');

function gameWith(type: PotionId, seed = 4): { g: Game; potion: Item } {
  const g = Game.start(createWorld(seed, { almanac: `layout:rooms,${only(type)}` }), true);
  // Known types: these tests are about effects; unknown potions (I-09) are tested in scrolls.test.ts.
  g.world.potionsKnown = [...POTION_IDS];
  const potion = makeItem('potion', 1, g.genCtx('test-potion'));
  g.run.player.inventory.push(potion);
  return { g, potion };
}

describe('potions (bet 008)', () => {
  it('a world splits its potions by their shares; a share of 0 is never found', () => {
    for (const type of POTION_IDS) {
      const g = Game.start(createWorld(9, { almanac: only(type) }), true);
      for (let i = 0; i < 20; i++) expect(makeItem('potion', 1, g.genCtx(i)).potion).toBe(type);
    }
    const g = Game.start(createWorld(9, { almanac: 'potion:speed:0' }), true);
    const seen = new Set(Array.from({ length: 300 }, (_, i) => makeItem('potion', 1, g.genCtx(i)).potion));
    expect(seen.has('speed')).toBe(false);
    expect(seen.size).toBe(POTION_IDS.length - 1);
    const j = Game.start(createWorld(9, { almanac: only('juice') }), true);
    j.world.potionsKnown = ['juice'];
    expect(j.lex.itemName(makeItem('potion', 1, j.genCtx(1)))).toBe('Fruit Juice');
  });

  it('Healing restores 40% of max HP, never less than the old 8', () => {
    const { g, potion } = gameWith('healing');
    g.run.monsters = [];
    g.run.player.hp = 1;
    g.act({ type: 'use', id: potion.id });
    expect(g.run.player.hp).toBe(1 + Math.round(Math.max(B.potion.heal, g.stats.maxHp * B.potions.healing)));
  });

  it('Speed: two actions per turn for 20 turns', () => {
    const { g, potion } = gameWith('speed');
    g.run.monsters = [];
    g.act({ type: 'use', id: potion.id });
    const t0 = g.run.turn;
    for (let i = 0; i < 10; i++) g.act({ type: 'wait' });
    expect(g.run.turn - t0).toBe(5);
    for (let i = 0; i < 60; i++) g.act({ type: 'wait' });
    expect(g.run.player.haste ?? 0).toBe(0);
    const t1 = g.run.turn;
    g.act({ type: 'wait' });
    expect(g.run.turn - t1).toBe(1);
  });

  it('Detection: every monster on the floor shows for 50 turns', () => {
    const { g, potion } = gameWith('detection');
    const hidden = () => g.run.monsters.filter((m) => !g.isVisible(m.x, m.y)).length;
    expect(g.run.monsters.length).toBeGreaterThan(0);
    g.act({ type: 'use', id: potion.id });
    expect(hidden()).toBe(0);
    for (let i = 0; i < B.potions.detectTurns + 2 && !g.run.over; i++) g.act({ type: 'wait' });
    expect(g.run.player.detect ?? 0).toBe(0);
  });

  it('Juice fills 30% of the hunger bar', () => {
    const { g, potion } = gameWith('juice');
    g.run.monsters = [];
    g.run.player.satiety = 10;
    g.act({ type: 'use', id: potion.id });
    expect(g.run.player.satiety).toBeGreaterThan(10 + B.hunger.maxSatiety * B.potions.juice - 5);
  });

  it('Experience gives the next level', () => {
    const { g, potion } = gameWith('experience');
    g.run.monsters = [];
    g.act({ type: 'use', id: potion.id });
    expect(g.run.player.level).toBe(2);
  });

  it('foes drink only Healing', () => {
    const { g } = gameWith('speed');
    const m = g.run.monsters[0];
    m.carry = makeItem('potion', 1, g.genCtx('carry'));
    m.hp = 1;
    m.aware = true;
    g.act({ type: 'wait' });
    expect(m.carry?.potion).toBe('speed');
  });

  it('the AI drinks Experience when nothing is near, and Speed when two foes close in', () => {
    const { g, potion } = gameWith('experience');
    g.run.monsters = [];
    expect(potionAction(g, 'calm')).toEqual({ type: 'use', id: potion.id });
    const s = gameWith('speed', 6);
    const p = s.g.run.player;
    s.g.run.monsters = s.g.run.monsters.slice(0, 2);
    s.g.run.monsters.forEach((m, i) => Object.assign(m, { x: p.x + 1, y: p.y + (i ? 1 : 0) }));
    // Make sure both stand on open floor near the hero.
    s.g.refreshVision();
    if (s.g.run.monsters.every((m) => s.g.isVisible(m.x, m.y))) expect(potionAction(s.g, 'fight')).toEqual({ type: 'use', id: s.potion.id });
  });

  it('the AI plays worlds of every potion and drinks each type', () => {
    const drunk: Record<string, number> = {};
    for (let seed = 1; seed <= 6; seed++) {
      const g = Game.start(createWorld(seed, { almanac: 'potions:100,abundance:80' }), true);
      const rng = new Rng(seed);
      // Drink Healing at 70% HP, not the usual 40%, so a sturdy hero (scrolls, bet 015) still drinks some.
      for (let i = 0; i < 2500 && !g.run.over; i++) g.act(explorerAction(g, rng, { healBelow: 0.7 }));
      for (const t of POTION_IDS) drunk[t] = (drunk[t] ?? 0) + (g.tally[`potion:${t}`] ?? 0);
    }
    for (const t of POTION_IDS) expect(drunk[t], t).toBeGreaterThan(0);
  }, 30000);

  it('the world card describes each potion in plain numbers', () => {
    const c = worldCard(createWorld(3).model!);
    expect(c.potions.find((p) => p.id === 'speed')!.does).toBe(`You act twice per turn for ${B.potions.speedTurns} turns`);
    for (const p of c.potions) expect(p.does).not.toMatch(/half|twice as|double|a while/i);
  });
});
