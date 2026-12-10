import { describe, expect, it } from 'vitest';
import { magicOdds, rollModel } from '../rules/world-model.ts';
import { worldCard } from '../copy/world-text.ts';
import { itemLabel, makeItem, makeRare } from '../engine/content.ts';
import { ARMOUR_ENCHANTS, ENCHANTS, WEAPON_ENCHANTS, applyEnchant, type EnchantId } from '../engine/enchantments.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import type { Item, Monster } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { CURSE_MESSAGES, ENCHANT_MESSAGES, enchantDoes } from '../copy/enchant-text.ts';
import { thirdPerson } from '../copy/voice.ts';

function game(seed = 4): Game {
  const g = Game.start(createWorld(seed, { almanac: 'layout:rooms' }), true);
  g.run.monsters = [];
  return g;
}

function gear(g: Game, kind: 'weapon' | 'armor', id: EnchantId): Item {
  const it = makeItem(kind, 1, g.genCtx(`test-${kind}-${id}`));
  delete it.enchant;
  delete it.slays;
  return applyEnchant(it, id, new Rng(1));
}

const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);
type Private = { harm(m: Monster): void; monsterAttack(m: Monster): void; tick(): void };
const priv = (g: Game) => g as unknown as Private;

function foeNextTo(g: Game, hp = 50): Monster {
  const p = g.run.player;
  const m: Monster = { id: 999, kind: 'goblin', x: p.x + 1, y: p.y, hp, maxHp: hp, atk: 20, def: 0, xp: 1, aware: true, stun: 0, element: null };
  g.run.monsters.push(m);
  return m;
}

describe('enchantments (bet 016)', () => {
  it('some weapons and armour found on floors 2 and down carry one; floor 1 never', () => {
    const g = Game.start(createWorld(11), true);
    const onFirst = g.run.items.filter((fi) => fi.item.enchant && !fi.item.rare);
    expect(onFirst.length).toBe(0);
    const seen = new Set<string>();
    let gearCount = 0;
    let enchanted = 0;
    for (let d = 2; d <= 60; d++) {
      enter(g, d);
      for (const fi of g.run.items) {
        if (fi.item.kind !== 'weapon' && fi.item.kind !== 'armor') continue;
        gearCount++;
        if (fi.item.enchant) {
          enchanted++;
          seen.add(fi.item.enchant);
          if (fi.item.kind === 'weapon') expect(WEAPON_ENCHANTS).toContain(fi.item.enchant);
          else expect(ARMOUR_ENCHANTS).toContain(fi.item.enchant);
        }
      }
    }
    expect(enchanted).toBeGreaterThan(0);
    expect(enchanted / gearCount).toBeLessThan(0.4);
    expect(seen.size).toBeGreaterThan(4);
  });

  it('Masterwork gear always carries one', () => {
    const g = game();
    for (let i = 0; i < 10; i++) {
      const it = makeRare(makeItem(i % 2 ? 'weapon' : 'armor', 1, g.genCtx(`rare-${i}`)));
      expect(it.enchant).toBeTruthy();
    }
  });

  it('names the piece and says what it does', () => {
    const g = game();
    for (const id of WEAPON_ENCHANTS) {
      const it = gear(g, 'weapon', id);
      const label = itemLabel(it, g.ctx, g.lex);
      expect(label).not.toBe(g.lex.itemName({ ...it, enchant: undefined }));
      expect(enchantDoes(it)).toMatch(/\d/);
      expect(enchantDoes(it)).not.toContain('{');
    }
    for (const id of ARMOUR_ENCHANTS) {
      const it = gear(g, 'armor', id);
      expect(itemLabel(it, g.ctx, g.lex)).toMatch(/ of [A-Z]/);
      expect(enchantDoes(it)).toMatch(/\d/);
    }
    const sword = gear(g, 'weapon', 'keen');
    sword.rare = true;
    sword.plus = 1;
    expect(itemLabel(sword, g.ctx, g.lex)).toMatch(/^Masterwork keen .* \+1$/);
  });

  it('Vitality, Evasion and Seeing change the numbers only while worn', () => {
    const g = game();
    const p = g.run.player;
    p.armor = null;
    const base = g.stats;
    p.armor = gear(g, 'armor', 'vitality');
    expect(g.stats.maxHp).toBe(base.maxHp + ENCHANTS.vitality);
    p.armor = gear(g, 'armor', 'evasion');
    expect(g.stats.enemyHit).toBeCloseTo(base.enemyHit * ENCHANTS.evasion);
    p.armor = gear(g, 'armor', 'seeing');
    expect(g.stats.sight).toBe(base.sight + ENCHANTS.seeing);
  });

  it('Slaying doubles damage on its kind of foe', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = gear(g, 'weapon', 'stunning');
    p.weapon.enchant = undefined;
    const a = foeNextTo(g);
    priv(g).harm(a);
    const plain = 50 - a.hp;
    p.weapon.enchant = 'slaying';
    p.weapon.slays = 'goblin';
    const b = foeNextTo(g);
    priv(g).harm(b);
    expect(50 - b.hp).toBeGreaterThanOrEqual(plain * 2 - 1);
  });

  it('Vampiric heals on a hit; Thorns hurts a foe that hits you; Mending heals over time', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = gear(g, 'weapon', 'vampiric');
    p.hp = 5;
    const target = foeNextTo(g, 500);
    for (let i = 0; i < 20 && target.hp === 500; i++) priv(g).harm(target);
    expect(p.hp).toBe(5 + ENCHANTS.vampiric);

    p.armor = gear(g, 'armor', 'thorns');
    p.hp = 999;
    const m = foeNextTo(g);
    for (let i = 0; i < 20 && m.hp === 50; i++) priv(g).monsterAttack(m);
    expect(m.hp).toBe(50 - ENCHANTS.thorns);

    g.run.monsters = [];
    p.armor = gear(g, 'armor', 'mending');
    p.hp = 3;
    for (let i = 0; i < ENCHANTS.mendEvery; i++) priv(g).tick();
    expect(p.hp).toBeGreaterThanOrEqual(4);
  });

  it('log lines retell in the third person when the AI plays', () => {
    for (const line of Object.values(ENCHANT_MESSAGES)) {
      const text = line.replace('{foe}', 'rat').replace('{n}', '1');
      expect(thirdPerson(text, 'Sable')).not.toMatch(/\byou(r)?\b/i);
    }
  });
});

describe('curses (bet 016, slice 2)', () => {
  function cursed(g: Game, kind: 'weapon' | 'armor', curse: Item['curse']): Item {
    const it = makeItem(kind, 1, g.genCtx(`cursed-${kind}-${curse}`));
    delete it.enchant;
    it.rare = false;
    it.curse = curse;
    g.run.player.inventory.push(it);
    return it;
  }
  const act = (g: Game, a: Parameters<Game['act']>[0]) => g.act(a);

  it('some plain-looking gear on floors 2 and down is cursed; Masterwork never', () => {
    const g = Game.start(createWorld(11), true);
    let gearCount = 0;
    let curses = 0;
    for (let d = 2; d <= 80; d++) {
      enter(g, d);
      for (const fi of g.run.items) {
        if (fi.item.kind !== 'weapon' && fi.item.kind !== 'armor') continue;
        gearCount++;
        if (fi.item.curse) {
          curses++;
          expect(fi.item.rare).toBeFalsy();
          expect(fi.item.enchant).toBeFalsy();
          // Hidden until worn: the name is the plain name.
          expect(itemLabel(fi.item, g.ctx, g.lex)).toBe(itemLabel({ ...fi.item, curse: undefined }, g.ctx, g.lex));
        }
      }
    }
    expect(curses).toBeGreaterThan(0);
    expect(curses / gearCount).toBeLessThan(0.2);
    const rare = makeRare(makeItem('armor', 3, g.genCtx('r')));
    expect(rare.curse).toBeUndefined();
  });

  it('shows itself when wielded, then won’t come off; an Enchant scroll lifts it', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = null;
    const w = cursed(g, 'weapon', 'clumsy');
    act(g, { type: 'equip', id: w.id });
    expect(p.weapon).toBe(w);
    expect(w.curseKnown).toBe(true);
    expect(itemLabel(w, g.ctx, g.lex)).toMatch(/^Clumsy /);
    expect(enchantDoes(w)).toMatch(/^Cursed/);
    const other = makeItem('weapon', 1, g.genCtx('other'));
    delete other.curse;
    p.inventory.push(other);
    act(g, { type: 'equip', id: other.id });
    expect(p.weapon).toBe(w);
    act(g, { type: 'unequip', slot: 'weapon' } as Parameters<Game['act']>[0]);
    expect(p.weapon).toBe(w);
    const scroll = makeItem('scroll', 2, g.genCtx('s'));
    scroll.scroll = 'enchantWeapon';
    scroll.key = 'scroll:enchantWeapon';
    (g as unknown as { read(i: Item): void }).read(scroll);
    expect(w.curse).toBeUndefined();
    act(g, { type: 'equip', id: other.id });
    expect(p.weapon).toBe(other);
  });

  it('Frailty, Gloom and Vulnerability hurt while worn', () => {
    const g = game();
    const p = g.run.player;
    p.armor = null;
    const base = g.stats;
    p.armor = cursed(g, 'armor', 'frailty');
    expect(g.stats.maxHp).toBe(base.maxHp - ENCHANTS.frailty);
    p.armor = cursed(g, 'armor', 'gloom');
    expect(g.stats.sight).toBe(Math.max(1, base.sight - ENCHANTS.gloom));
    p.armor = null;
    p.hp = 999;
    const m = foeNextTo(g);
    m.atk = 5;
    for (let i = 0; i < 30 && p.hp === 999; i++) priv(g).monsterAttack(m);
    const plain = 999 - p.hp;
    p.armor = cursed(g, 'armor', 'vulnerability');
    p.hp = 999;
    for (let i = 0; i < 30 && p.hp === 999; i++) priv(g).monsterAttack(m);
    expect(999 - p.hp).toBeGreaterThanOrEqual(plain + ENCHANTS.vulnerability - (g.stats.defense - base.defense) - 1);
  });

  it('Thirsting never takes your last HP', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = cursed(g, 'weapon', 'thirsting');
    p.hp = 1;
    for (let i = 0; i < 30; i++) priv(g).harm(foeNextTo(g, 500));
    expect(p.hp).toBe(1);
  });

  it('curse log lines retell in the third person', () => {
    for (const line of Object.values(CURSE_MESSAGES)) {
      const text = line.replace('{item}', 'short sword').replace('{foe}', 'rat').replace('{n}', '1').replace('{does}', 'max HP -5');
      expect(thirdPerson(text, 'Sable')).not.toMatch(/\byou(r)?\b/i);
    }
  });
});

describe('Magic scale: how common enchantments and curses are (bet 016)', () => {
  const tally = (magic: number) => {
    const g = Game.start(createWorld(21, { almanac: 'layout:rooms' }), true);
    g.world.model!.scales.magic = magic;
    let enchanted = 0;
    let cursed = 0;
    for (let i = 0; i < 400; i++) {
      const it = makeItem(i % 2 ? 'weapon' : 'armor', 4, g.genCtx(`magic-${i}`));
      if (it.rare) continue;
      if (it.enchant) enchanted++;
      if (it.curse) cursed++;
    }
    return { enchanted, cursed };
  };

  it('at 0 nothing is enchanted or cursed; at 100 both are more common than at 50', () => {
    const none = tally(0);
    const mid = tally(50);
    const lots = tally(100);
    expect(none).toEqual({ enchanted: 0, cursed: 0 });
    expect(lots.enchanted).toBeGreaterThan(mid.enchanted);
    expect(lots.cursed).toBeGreaterThan(mid.cursed);
  });

  it('a world rolled before Magic existed reads as 50 (×1)', () => {
    expect(magicOdds(undefined)).toEqual({ enchant: 1, curse: 1 });
    const m = rollModel(5);
    delete (m.scales as Partial<typeof m.scales>).magic;
    expect(magicOdds(m)).toEqual({ enchant: 1, curse: 1 });
  });

  it('every world rolls it, keeps its other rolls, and shows it on the world card', () => {
    const m = rollModel(9);
    expect(m.scales.magic).toBeGreaterThanOrEqual(0);
    expect(m.scales.magic).toBeLessThanOrEqual(100);
    expect(worldCard(m).scales.some((s) => s.id === 'magic' && s.name === 'Magic')).toBe(true);
  });
});
