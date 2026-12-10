/**
 * Bet 022: synergies (I-17). A synergy is a named pair: when both of its two parts are active at
 * once, one of them gets stronger by a plain number. The parts are things the hero already has:
 * a running buff (bet 020), an enchantment on the weapon, bow or armour (bet 016), or the
 * character (bet 004). Nothing new to find: the fun is noticing that two things you hold line up.
 *
 * Every pair names both parts, so it reads on a chip: "Bloodlust: Might + Vampiric, Vampiric
 * heals 3 a hit". Effects multiply into each other where they meet (Herbalist's 2 HP a tick with
 * Deep Mending's tick every turn is 2 HP every turn).
 *
 * The numbers live here, not in BALANCE, while the bet is open (a Kill sets `SYNERGY.on` false or
 * deletes this file and its hooks). Player-facing words: copy/synergy-text.ts.
 */
import type { BuffId } from './buffs.ts';
import type { EnchantId } from './enchantments.ts';
import type { Item, Player } from './types.ts';
import type { CharacterId } from '../rules/characters.ts';

export const SYNERGY_IDS = ['bloodlust', 'shatter', 'spikedShell', 'deepMending', 'battleFury', 'cutthroat', 'herbalist', 'brewer'] as const;
export type SynergyId = (typeof SYNERGY_IDS)[number];

/** One part of a pair: a running buff, an enchantment the hero holds or wears, or the character. */
export type SynergyPart = { buff: BuffId } | { enchant: EnchantId } | { character: CharacterId } | { anyBuff: true };

export const SYNERGY = {
  /** Off: no synergy ever switches on (for the probe and a cheap Kill). */
  on: true as boolean,
  /** Bloodlust (Might + Vampiric): HP back on each hit, instead of Vampiric's 1. */
  bloodlust: 3,
  /** Shatter (Might + Stunning): damage × against a stunned foe. */
  shatter: 1.5,
  /** Spiked Shell (Stoneskin + Thorns): Thorns' damage back ×. */
  spikedShell: 2,
  /** Deep Mending (Regeneration + Mending): Regeneration heals every this many turns, instead of 2. */
  deepMending: 1,
  /** Battle Fury (Fighter + Might): Might's attack × this instead of 1.5. */
  battleFury: 2,
  /** Cutthroat (Rogue + Keen): Keen's critical chance ×. */
  cutthroat: 2,
  /** Herbalist (Forager + Regeneration): HP back each time Regeneration heals, instead of 1. */
  herbalist: 2,
  /** Brewer (Scholar + a buff potion): buffs the Scholar drinks last × this. */
  brewer: 1.5,
  /** What the AI thinks gear that completes a pair is worth, next to attack or defence +1. */
  worth: 1,
};

/** Each pair's two parts, in the order the words name them. */
export const SYNERGY_PARTS: Record<SynergyId, [SynergyPart, SynergyPart]> = {
  bloodlust: [{ buff: 'might' }, { enchant: 'vampiric' }],
  shatter: [{ buff: 'might' }, { enchant: 'stunning' }],
  spikedShell: [{ buff: 'stoneskin' }, { enchant: 'thorns' }],
  deepMending: [{ buff: 'regeneration' }, { enchant: 'mending' }],
  battleFury: [{ character: 'fighter' }, { buff: 'might' }],
  cutthroat: [{ character: 'lamplighter' }, { enchant: 'keen' }],
  herbalist: [{ character: 'forager' }, { buff: 'regeneration' }],
  brewer: [{ character: 'scholar' }, { anyBuff: true }],
};

type Hero = Pick<Player, 'buffs' | 'character' | 'weapon' | 'armor' | 'bow'>;

/** The enchantments the hero holds or wears right now (weapon, bow or staff, armour). */
function held(p: Hero): (EnchantId | undefined)[] {
  return [p.weapon?.enchant, p.bow?.enchant, p.armor?.enchant];
}

/** Is this part active for the hero now? */
export function partOn(p: Hero, part: SynergyPart): boolean {
  if ('buff' in part) return (p.buffs?.[part.buff] ?? 0) > 0;
  if ('enchant' in part) return held(p).includes(part.enchant);
  if ('character' in part) return p.character === part.character;
  return Object.values(p.buffs ?? {}).some((t) => (t ?? 0) > 0);
}

/** Is this synergy on (both parts active)? */
export function synergyOn(p: Hero, id: SynergyId): boolean {
  return SYNERGY.on && SYNERGY_PARTS[id].every((part) => partOn(p, part));
}

/** Every synergy on now, in list order (the UI's chips). */
export function activeSynergies(p: Hero): SynergyId[] {
  return SYNERGY_IDS.filter((id) => synergyOn(p, id));
}

/**
 * The synergies this item would switch on, or keep on, for this hero if held or worn, counting
 * a buff the hero carries a potion of as good as running (the AI's gear choice).
 */
export function synergiesWith(p: Hero, item: Item | null | undefined, carried: BuffId[]): SynergyId[] {
  const e = item?.enchant;
  if (!e || !SYNERGY.on) return [];
  const can = (part: SynergyPart) => ('buff' in part ? carried.includes(part.buff) || partOn(p, part) : 'enchant' in part ? part.enchant === e : partOn(p, part));
  return SYNERGY_IDS.filter((id) => SYNERGY_PARTS[id].some((part) => 'enchant' in part && part.enchant === e) && SYNERGY_PARTS[id].every(can));
}

/**
 * Remember which synergies are on, and say which just switched on or off (for the log).
 * Kept on the player so a saved world doesn't announce them again.
 */
export function updateSynergies(p: Player): { started: SynergyId[]; ended: SynergyId[] } {
  const now = activeSynergies(p);
  const was = p.synergies ?? [];
  const started = now.filter((id) => !was.includes(id));
  const ended = was.filter((id) => !now.includes(id));
  if (now.length) p.synergies = now;
  else delete p.synergies;
  return { started, ended };
}
