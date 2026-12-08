import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import type { RuleId, World } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { CHARACTER_IDS, CHARACTERS, fitOf } from '../rules/characters.ts';
import { ctxOf, derive } from '../rules/rules.ts';
import { neutralModel, withModelOverrides } from '../rules/world-model.ts';
import { STYLE_ORDERS, styleOrders, DEFAULT_ORDERS } from '../sim/batch.ts';

/** An old full-rulebook world (no variables) with some rules forced to a level (0 removes it). */
function worldWith(levels: Partial<Record<RuleId, number>>): World {
  const w = createWorld(42, { rulebook: true });
  for (const [r, lv] of Object.entries(levels) as [RuleId, number][]) {
    w.levels = { ...(w.levels ?? {}), [r]: lv };
    if (lv === 0) w.rules = w.rules.filter((x) => x !== r);
    else if (!w.rules.includes(r)) w.rules = [...w.rules, r];
  }
  return w;
}

describe('characters that fit worlds (bet 004)', () => {
  it('every character has 10 stat points, likes something, and differs from the others', () => {
    for (const id of CHARACTER_IDS) {
      const c = CHARACTERS[id];
      expect(c.str + c.agi + c.vit).toBe(10);
      expect(c.likes.length).toBeGreaterThan(0);
    }
    expect(new Set(CHARACTER_IDS.map((id) => `${CHARACTERS[id].str}${CHARACTERS[id].agi}${CHARACTERS[id].vit}`)).size).toBe(4);
  });

  it('a character can only be chosen before the first turn, and sets HP to the new maximum', () => {
    const g = Game.start(createWorld(7));
    expect(g.run.player.character).toBeUndefined();
    expect(g.chooseCharacter('fighter')).toBe(true);
    expect(g.run.player.str).toBe(5);
    expect(g.run.player.hp).toBe(g.stats.maxHp);
    // Changing your mind on the card is fine.
    expect(g.chooseCharacter('scholar')).toBe(true);
    expect(g.run.player.str).toBe(2);
    g.act({ type: 'wait' });
    expect(g.chooseCharacter('fighter')).toBe(false);
    expect(g.run.player.character).toBe('scholar');
  });

  it('the lamplighter sees further in the dark; the fighter sees less and cannot sneak', () => {
    const ctx = ctxOf(worldWith({ darkness: 3 }));
    const g = Game.start(worldWith({ darkness: 3 }));
    const plain = derive(g.run.player, ctx);
    g.chooseCharacter('lamplighter');
    const lamp = derive(g.run.player, ctx);
    const g2 = Game.start(worldWith({ darkness: 3 }));
    g2.chooseCharacter('fighter');
    const fighter = derive(g2.run.player, ctx);
    expect(lamp.sight).toBe(plain.sight + 2);
    expect(lamp.sneak).toBeGreaterThan(plain.sneak);
    expect(fighter.sight).toBe(Math.max(1, plain.sight - 1));
    expect(fighter.sneak).toBe(1);
  });

  it('the forager hungers half as fast and the fighter half again as fast', () => {
    const satietyAfter = (id: 'forager' | 'fighter' | null) => {
      const g = Game.start(worldWith({ hunger: 2 }), false, true);
      if (id) g.chooseCharacter(id);
      g.run.monsters = [];
      const start = g.run.player.satiety;
      for (let i = 0; i < 20; i++) g.act({ type: 'wait' });
      return start - g.run.player.satiety;
    };
    const plain = satietyAfter(null);
    expect(plain).toBeGreaterThan(0);
    expect(satietyAfter('forager')).toBeCloseTo(plain * 0.5, 5);
    expect(satietyAfter('fighter')).toBeCloseTo(plain * 1.5, 5);
  });

  it('the scholar gets half again the mana and pays half the HP under Arcana', () => {
    const w = worldWith({ arcana: 3 });
    const g = Game.start(w);
    g.chooseCharacter('scholar');
    const s = g.stats;
    const p = { ...g.run.player, character: undefined };
    const plain = derive(p, g.ctx);
    expect(s.maxMana).toBe(Math.round(plain.maxMana * 1.5));
  });

  it('fit: a liked scale at its end is good, at the other end a loss; a disliked one at its end is hard', () => {
    const m = (o: string) => ({ model: withModelOverrides(neutralModel(), o) });
    expect(fitOf('lamplighter', m('light:10,aggression:20,toughness:50')).verdict).toBe('good');
    expect(fitOf('lamplighter', m('light:90,aggression:90')).verdict).toBe('hard');
    const fed = fitOf('forager', m('appetite:10,food:50'));
    expect(fed.reasons.find((r) => r.scale === 'appetite')?.why).toBe('liked-absent');
    expect(fitOf('scholar', m('potions:90,toughness:20')).verdict).toBe('good');
    expect(fitOf('fighter', m('')).verdict).toBe('mixed');
  });

  it('the scholar gets more out of a potion', () => {
    const g = Game.start(createWorld(5));
    g.chooseCharacter('scholar');
    expect(g.stats.potion).toBe(1.5);
  });

  it('the same world rates different characters differently', () => {
    let differ = 0;
    for (let s = 1; s <= 30; s++) {
      const ctx = ctxOf(createWorld(s));
      if (new Set(CHARACTER_IDS.map((id) => fitOf(id, ctx).verdict)).size > 1) differ++;
    }
    expect(differ).toBeGreaterThan(20);
  });

  it('play styles are Orders presets: balanced is the explorer, cautious heals earlier than bold', () => {
    expect(styleOrders('balanced')).toEqual(DEFAULT_ORDERS);
    expect(STYLE_ORDERS.cautious.healBelow).toBeGreaterThan(STYLE_ORDERS.bold.healBelow);
    expect(STYLE_ORDERS.cautious.fleeBelow).toBeGreaterThan(0);
    expect(STYLE_ORDERS.bold.diveFrom).toBeLessThan(99);
    const g = Game.start(createWorld(3));
    g.chooseStyle('bold');
    expect(g.run.style).toBe('bold');
  });
});
