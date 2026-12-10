import { describe, expect, it } from 'vitest';
import { BUFFS } from '../engine/buffs.ts';
import { makeItem, makeMonster } from '../engine/content.ts';
import { Game } from '../engine/game.ts';
import type { Item } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { POTION_IDS, type PotionId } from '../rules/world-model.ts';
import { potionAction } from './bot.ts';

/** Shares that make every potion in the world this one type. */
const only = (type: PotionId) => POTION_IDS.map((t) => `potion:${t}:${t === type ? 100 : 0}`).join(',');

function gameWith(type: PotionId): { g: Game; potion: Item } {
  const g = Game.start(createWorld(4, { almanac: `layout:rooms,${only(type)}` }), true);
  g.world.potionsKnown = [...POTION_IDS];
  const potion = makeItem('potion', 1, g.genCtx('test-potion'));
  g.run.player.inventory.push(potion);
  g.run.monsters = [];
  return { g, potion };
}

/** Let turns pass quietly. */
const wait = (g: Game, n: number) => {
  for (let i = 0; i < n; i++) g.act({ type: 'wait' });
};

describe('temporary buffs (I-17)', () => {
  it('Might: attack 1.5x for 30 turns (the drinking turn is the first), then it wears off with a line in the log', () => {
    const { g, potion } = gameWith('might');
    expect(potion.potion).toBe('might');
    const before = g.stats.attack;
    g.act({ type: 'use', id: potion.id });
    expect(g.stats.attack).toBe(Math.ceil(before * BUFFS.might));
    expect(g.run.log.some((l) => /Power surges/.test(l.text))).toBe(true);
    wait(g, BUFFS.turns.might - 2);
    expect(g.stats.attack).toBe(Math.ceil(before * BUFFS.might));
    wait(g, 1);
    expect(g.stats.attack).toBe(before);
    expect(g.run.player.buffs?.might).toBeUndefined();
    expect(g.run.log.some((l) => /drains back/.test(l.text))).toBe(true);
  });

  it('Stoneskin: defence +3 while it lasts; drinking again adds its turns (up to 2x its length), never its effect', () => {
    const { g, potion } = gameWith('stoneskin');
    const before = g.stats.defense;
    g.act({ type: 'use', id: potion.id });
    expect(g.stats.defense).toBe(before + BUFFS.stoneskin);
    wait(g, 10);
    const again = makeItem('potion', 1, g.genCtx('again'));
    g.run.player.inventory.push(again);
    const left = g.run.player.buffs!.stoneskin!;
    g.act({ type: 'use', id: again.id });
    expect(g.stats.defense).toBe(before + BUFFS.stoneskin);
    expect(g.run.player.buffs?.stoneskin).toBe(left + BUFFS.turns.stoneskin - 1);
    const third = makeItem('potion', 1, g.genCtx('third'));
    g.run.player.inventory.push(third);
    g.act({ type: 'use', id: third.id });
    expect(g.run.player.buffs?.stoneskin).toBe(BUFFS.turns.stoneskin * BUFFS.stackCap - 1);
  });

  it('Regeneration: 1 HP every 2 turns, up to max HP', () => {
    const { g, potion } = gameWith('regeneration');
    const p = g.run.player;
    g.act({ type: 'use', id: potion.id });
    p.hp = 1;
    const max = g.stats.maxHp;
    wait(g, 10);
    // At least the buff's own healing (natural regen may add a little).
    expect(p.hp).toBeGreaterThanOrEqual(1 + Math.floor(10 / BUFFS.regenEvery) - 1);
    p.hp = max - 1;
    wait(g, 6);
    expect(p.hp).toBeLessThanOrEqual(max);
  });

  it('the AI drinks Might when a boss comes close, and Regeneration when badly hurt', () => {
    const { g, potion } = gameWith('might');
    const p = g.run.player;
    const boss = makeMonster('rat', 5, g.genCtx('b'), p.x + 1, p.y);
    boss.boss = true;
    boss.aware = true;
    g.run.monsters = [boss];
    g.refreshVision();
    if (g.isVisible(boss.x, boss.y)) expect(potionAction(g, 'fight')).toEqual({ type: 'use', id: potion.id });
    const r = gameWith('regeneration');
    r.g.run.player.hp = 1;
    r.g.run.player.inventory = [r.potion];
    expect(potionAction(r.g, 'calm')).toEqual({ type: 'use', id: r.potion.id });
  });
});
