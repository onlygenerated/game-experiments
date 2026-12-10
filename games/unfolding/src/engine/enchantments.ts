/**
 * Bet 016: enchantments on weapons and armour (Brogue runics, Shattered Pixel Dungeon
 * enchantments and glyphs). A piece of gear found in a world of variables may carry one; it
 * works while the piece is wielded or worn. Masterwork gear (bet 011) always carries one.
 *
 * Rolled on a random stream of their own (seeded from the item), so every floor's other
 * contents stay as they were. The numbers live here, not in BALANCE, while the bet is open
 * (a Kill deletes this file and its hooks). Player-facing words: copy/enchant-text.ts.
 */
import type { Derived } from '../rules/ctx.ts';
import { hashSeed, Rng } from './rng.ts';
import type { Item, MonsterKind, Player } from './types.ts';

export const WEAPON_ENCHANTS = ['keen', 'vampiric', 'stunning', 'slaying'] as const;
export const ARMOUR_ENCHANTS = ['thorns', 'vitality', 'evasion', 'mending', 'seeing'] as const;
export type WeaponEnchant = (typeof WEAPON_ENCHANTS)[number];
export type ArmourEnchant = (typeof ARMOUR_ENCHANTS)[number];
export type EnchantId = WeaponEnchant | ArmourEnchant;

/**
 * Curses: the bad twins (Brogue's malevolent runics, SPD's curses, NetHack's welded weapon).
 * A cursed piece looks plain until you wield or wear it; then it won't come off until an
 * Enchant scroll lifts the curse (or the piece breaks).
 */
export const WEAPON_CURSES = ['mercy', 'clumsy', 'thirsting'] as const;
export const ARMOUR_CURSES = ['frailty', 'vulnerability', 'gloom'] as const;
export type CurseId = (typeof WEAPON_CURSES)[number] | (typeof ARMOUR_CURSES)[number];

export const SLAYABLE: MonsterKind[] = ['rat', 'bat', 'goblin', 'slime'];

export const ENCHANTS = {
  /** Chance a weapon or armour found on floor 2 or deeper carries an enchantment. Masterwork: always. */
  chance: 0.15,
  /** From this floor down. */
  fromDepth: 2,
  /** Keen: chance a hit lands as a critical, and its damage ×. */
  keenChance: 0.2,
  keenMult: 2,
  /** Vampiric: HP back on every hit that lands. */
  vampiric: 1,
  /** Stunning: chance a hit stuns the foe for a turn. */
  stunChance: 0.25,
  /** Slaying: damage × against its one kind of foe. */
  slayMult: 2,
  /** Thorns: damage back to a foe that hits you in melee. */
  thorns: 2,
  /** Vitality: max HP +this. */
  vitality: 5,
  /** Evasion: foes' chance to hit you ×this (0.8 = -20%). */
  evasion: 0.8,
  /** Mending: 1 HP back every this many turns. */
  mendEvery: 8,
  /** Seeing: sight +this many tiles. */
  seeing: 2,
  /** Chance a piece found on floor 2 or deeper is cursed instead (never Masterwork). */
  curseChance: 0.12,
  /** Mercy: chance a hit heals the foe, and by how much. */
  mercyChance: 0.25,
  mercyHeal: 2,
  /** Clumsy: chance a swing misses outright. */
  clumsyMiss: 0.2,
  /** Thirsting: chance a hit costs you HP, and how much (never your last point). */
  thirstChance: 0.25,
  thirst: 1,
  /** Frailty: max HP -this. */
  frailty: 5,
  /** Vulnerability: damage +this from every blow that lands on you. */
  vulnerability: 1,
  /** Gloom: sight -this many tiles (never below 1). */
  gloom: 2,
  /** What the AI thinks an enchantment is worth next to attack or defence +1. */
  worth: 0.75,
};

/** The enchantment this piece carries, if any. */
export function enchantOf(item: Item | null | undefined): EnchantId | undefined {
  return item?.enchant;
}

/**
 * Maybe give a freshly made weapon or armour an enchantment. Its own stream: seeded from the
 * item id and the generator's state (read, never advanced), so no other roll moves.
 */
export function rollEnchant(item: Item, depth: number, stream: number, force = false, noSlay?: MonsterKind, odds = { enchant: 1, curse: 1 }): Item {
  if (item.enchant || item.curse || (item.kind !== 'weapon' && item.kind !== 'armor' && item.kind !== 'bow')) return item;
  const rng = new Rng(hashSeed('enchant', stream, item.id));
  // Bet 017: a bow takes weapon enchantments and curses.
  const weapon = item.kind !== 'armor';
  if (!force && depth < ENCHANTS.fromDepth) return item;
  if (force || rng.chance(ENCHANTS.chance * odds.enchant)) return applyEnchant(item, weapon ? rng.pick(WEAPON_ENCHANTS) : rng.pick(ARMOUR_ENCHANTS), rng, noSlay);
  // A plain-looking piece may be cursed instead; Masterwork never is.
  if (!item.rare && rng.chance(ENCHANTS.curseChance * odds.curse)) item.curse = weapon ? rng.pick(WEAPON_CURSES) : rng.pick(ARMOUR_CURSES);
  return item;
}

/** A cursed piece you hold or wear: it won't come off. */
export function stuck(item: Item | null | undefined): boolean {
  return !!item?.curse;
}

/**
 * Put a given enchantment on a piece (Slaying picks its foe from `rng`, never `noSlay`: bet 019,
 * a world's own Ruling family can't be slain by anything found in it).
 */
export function applyEnchant(item: Item, id: EnchantId, rng: Rng, noSlay?: MonsterKind): Item {
  item.enchant = id;
  if (id === 'slaying') item.slays = rng.pick(SLAYABLE.filter((k) => k !== noSlay));
  return item;
}

/** What worn and wielded enchantments do to the numbers (called from the Arms rule). */
export function enchantDerive(d: Derived, p: Player) {
  const a = p.armor?.enchant;
  if (a === 'vitality') d.maxHp += ENCHANTS.vitality;
  if (a === 'evasion') d.enemyHit *= ENCHANTS.evasion;
  if (a === 'seeing') d.sight += ENCHANTS.seeing;
  const c = p.armor?.curse;
  if (c === 'frailty') d.maxHp = Math.max(1, d.maxHp - ENCHANTS.frailty);
  if (c === 'gloom') d.sight = Math.max(1, d.sight - ENCHANTS.gloom);
}
