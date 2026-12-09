import { describe, expect, it } from 'vitest';
import { itemLabel, makeItem, makeRare } from '../engine/content.ts';
import { ARMOUR_ENCHANTS, ENCHANTS, WEAPON_ENCHANTS, applyEnchant, type EnchantId } from '../engine/enchantments.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import type { Item, Monster } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { ENCHANT_MESSAGES, enchantDoes } from '../copy/enchant-text.ts';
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
