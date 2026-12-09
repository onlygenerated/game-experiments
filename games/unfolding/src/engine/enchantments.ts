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
export function rollEnchant(item: Item, depth: number, stream: number, force = false): Item {
  if (item.enchant || (item.kind !== 'weapon' && item.kind !== 'armor')) return item;
  const rng = new Rng(hashSeed('enchant', stream, item.id));
  if (!force && (depth < ENCHANTS.fromDepth || !rng.chance(ENCHANTS.chance))) return item;
  return applyEnchant(item, item.kind === 'weapon' ? rng.pick(WEAPON_ENCHANTS) : rng.pick(ARMOUR_ENCHANTS), rng);
}

/** Put a given enchantment on a piece (Slaying picks its foe from `rng`). */
export function applyEnchant(item: Item, id: EnchantId, rng: Rng): Item {
  item.enchant = id;
  if (id === 'slaying') item.slays = rng.pick(SLAYABLE);
  return item;
}

/** What worn and wielded enchantments do to the numbers (called from the Arms rule). */
export function enchantDerive(d: Derived, p: Player) {
  const a = p.armor?.enchant;
  if (a === 'vitality') d.maxHp += ENCHANTS.vitality;
  if (a === 'evasion') d.enemyHit *= ENCHANTS.evasion;
  if (a === 'seeing') d.sight += ENCHANTS.seeing;
}
