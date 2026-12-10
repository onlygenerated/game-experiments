import { afterEach, describe, expect, it } from 'vitest';
import { BUFFS, giveBuff } from '../engine/buffs.ts';
import { makeItem } from '../engine/content.ts';
import { ENCHANTS, applyEnchant, type EnchantId } from '../engine/enchantments.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { SYNERGY, activeSynergies, synergiesWith, synergyOn } from '../engine/synergies.ts';
import type { Item, Monster } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { SYNERGY_WORDS, synergyLine } from '../copy/synergy-text.ts';
import { potionAction } from './bot.ts';
import { POTION_IDS } from '../rules/world-model.ts';

function game(): Game {
  const g = Game.start(createWorld(4, { almanac: 'layout:rooms' }), true);
  g.run.monsters = [];
  g.world.potionsKnown = [...POTION_IDS];
  return g;
}

function gear(g: Game, kind: 'weapon' | 'armor', id: EnchantId): Item {
  const it = makeItem(kind, 1, g.genCtx(`test-${kind}-${id}`));
  delete it.enchant;
  delete it.curse;
  return applyEnchant(it, id, new Rng(1));
}

type Private = { harm(m: Monster): void; monsterAttack(m: Monster): void; tick(): void };
const priv = (g: Game) => g as unknown as Private;

function foeNextTo(g: Game, hp = 50, dx = 1): Monster {
  const p = g.run.player;
  const m: Monster = { id: 900 + dx, kind: 'goblin', x: p.x + dx, y: p.y, hp, maxHp: hp, atk: 20, def: 0, xp: 1, aware: true, stun: 0, element: null };
  g.run.monsters.push(m);
  return m;
}

afterEach(() => {
  SYNERGY.on = true;
});

describe('synergies (bet 022)', () => {
  it('a pair switches on only while both parts are active, and the log says so once', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = gear(g, 'weapon', 'vampiric');
    expect(synergyOn(p, 'bloodlust')).toBe(false);
    giveBuff(p, 'might');
    expect(activeSynergies(p)).toEqual(['bloodlust']);
    priv(g).tick();
    priv(g).tick();
    expect(g.run.log.filter((l) => l.text.includes(SYNERGY_WORDS.bloodlust.name)).length).toBe(1);
    expect(g.tally['synergy:bloodlust']).toBe(1);
    p.weapon = null;
    priv(g).tick();
    expect(p.synergies).toBeUndefined();
    expect(g.run.log.some((l) => /Bloodlust fades/.test(l.text))).toBe(true);
  });

  it('Bloodlust: Might + Vampiric heals 3 a hit instead of 1', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = gear(g, 'weapon', 'vampiric');
    giveBuff(p, 'might');
    p.hp = 2;
    const t = foeNextTo(g, 500);
    for (let i = 0; i < 20 && t.hp === 500; i++) priv(g).harm(t);
    expect(p.hp).toBe(Math.min(g.stats.maxHp, 2 + SYNERGY.bloodlust));
  });

  it('Shatter: Might + Stunning hits a stunned foe 1.5x harder', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = gear(g, 'weapon', 'stunning');
    giveBuff(p, 'might');
    g.rng = new Rng(7);
    const a = foeNextTo(g, 500, 1);
    priv(g).harm(a);
    const plain = 500 - a.hp;
    const b = foeNextTo(g, 500, -1);
    b.stun = 3;
    g.rng = new Rng(7);
    priv(g).harm(b);
    if (plain > 0) expect(500 - b.hp).toBe(Math.ceil(plain * SYNERGY.shatter));
  });

  it('Spiked Shell: Stoneskin + Thorns hurts a melee attacker 2x', () => {
    const g = game();
    const p = g.run.player;
    p.armor = gear(g, 'armor', 'thorns');
    giveBuff(p, 'stoneskin');
    p.hp = 999;
    const m = foeNextTo(g);
    for (let i = 0; i < 20 && m.hp === 50; i++) priv(g).monsterAttack(m);
    expect(m.hp).toBe(50 - ENCHANTS.thorns * SYNERGY.spikedShell);
  });

  it('Battle Fury: a Fighter\'s Might is attack 2x; anyone else gets 1.5x', () => {
    const g = game();
    const p = g.run.player;
    p.character = undefined;
    const base = g.stats.attack;
    giveBuff(p, 'might');
    expect(g.stats.attack).toBe(Math.ceil(base * BUFFS.might));
    p.character = 'fighter';
    delete p.buffs;
    const fBase = g.stats.attack;
    giveBuff(p, 'might');
    expect(g.stats.attack).toBe(Math.ceil(fBase * SYNERGY.battleFury));
  });

  it('Deep Mending and Herbalist multiply: a Forager in Mending armour on Regeneration heals 2 every turn', () => {
    const g = game();
    const p = g.run.player;
    p.character = 'forager';
    p.armor = gear(g, 'armor', 'mending');
    giveBuff(p, 'regeneration');
    expect(activeSynergies(p)).toEqual(expect.arrayContaining(['deepMending', 'herbalist']));
    p.hp = 1;
    priv(g).tick();
    priv(g).tick();
    expect(p.hp).toBeGreaterThanOrEqual(1 + 2 * SYNERGY.herbalist);
  });

  it('Brewer: a Scholar\'s buffs last 1.5x; drinking again adds turns up to 2x that', () => {
    const g = game();
    const p = g.run.player;
    p.character = 'scholar';
    giveBuff(p, 'might');
    expect(p.buffs?.might).toBe(Math.round(BUFFS.turns.might * SYNERGY.brewer));
    giveBuff(p, 'might');
    giveBuff(p, 'might');
    expect(p.buffs?.might).toBe(Math.round(BUFFS.turns.might * SYNERGY.brewer) * BUFFS.stackCap);
  });

  it('switched off, nothing lines up', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = gear(g, 'weapon', 'vampiric');
    giveBuff(p, 'might');
    SYNERGY.on = false;
    expect(activeSynergies(p)).toEqual([]);
  });

  it('the AI drinks Might for two foes when it completes a pair, and values gear that completes one', () => {
    const g = game();
    const p = g.run.player;
    const might = makeItem('potion', 1, g.genCtx('m'));
    might.potion = 'might';
    p.inventory.push(might);
    foeNextTo(g, 50, 1);
    foeNextTo(g, 50, -1);
    g.refreshVision();
    expect(potionAction(g, 'fight')).toBeNull();
    p.weapon = gear(g, 'weapon', 'vampiric');
    expect(potionAction(g, 'fight')).toEqual({ type: 'use', id: might.id });
    expect(synergiesWith(p, gear(g, 'weapon', 'stunning'), ['might'])).toEqual(['shatter']);
    expect(synergiesWith(p, gear(g, 'weapon', 'keen'), ['might'])).toEqual([]);
  });

  it('every pair reads as name, both parts and a plain number', () => {
    expect(synergyLine('bloodlust')).toBe('Bloodlust (Might + Vampiric): Vampiric heals 3 HP a hit, not 1');
    expect(synergyLine('cutthroat')).toBe("Cutthroat (Rogue + Keen): Keen's critical chance 2x (40%)");
  });
});
