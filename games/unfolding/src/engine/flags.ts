/**
 * Bet 027 slice 2 (idea I-31): skill flags. Each character carries one flag, and a small share
 * of gear needs a flag to wield or wear: it is better than plain gear of its floor, but only a
 * hero with that flag can use it. Anyone can pick it up, carry it and sell it.
 *
 * Flags come from the character only (Phil, 2026-12-10). The numbers live here while the bet
 * is open. Words: copy/flag-text.ts.
 */
import { hashSeed, Rng } from './rng.ts';
import type { Item, Player } from './types.ts';
import type { CharacterId } from '../rules/characters.ts';

export type SkillFlag = 'heavy' | 'locks' | 'wild' | 'runes';
export const SKILL_FLAGS: SkillFlag[] = ['heavy', 'locks', 'wild', 'runes'];

/** Each character's flag. */
export const CHARACTER_FLAG: Record<CharacterId, SkillFlag> = {
  fighter: 'heavy',
  lamplighter: 'locks',
  forager: 'wild',
  scholar: 'runes',
};

export const FLAGGED = {
  /** Share of weapon, armour, bow and staff finds that need a flag (worlds of variables only). */
  chance: 0.1,
  /** Not on the first floor. */
  from: 2,
  /** Attack (weapons, bows, staffs) or defense (armour) on top of the plain piece. */
  bonus: 2,
};

/** Which flags gear of each kind can need: a find picks one of these at random. */
export const FLAGS_FOR: Partial<Record<Item['kind'], SkillFlag[]>> = {
  weapon: ['heavy', 'locks'],
  armor: ['heavy', 'wild'],
  bow: ['wild'],
  staff: ['runes'],
};

/** The flags this hero has (none for the plain hero). */
export function flagsOf(p: Pick<Player, 'character'>): SkillFlag[] {
  return p.character ? [CHARACTER_FLAG[p.character]] : [];
}

/** True when this hero can wield or wear the piece. */
export function canUse(p: Pick<Player, 'character'>, item: Pick<Item, 'needs'> | null | undefined): boolean {
  return !item?.needs || flagsOf(p).includes(item.needs);
}

/**
 * Now and then make a new piece of gear need a flag, and make it better for it. Draws from its
 * own RNG seeded from the generator's state (read, not advanced), so worlds roll everything
 * else exactly as before.
 */
export function rollFlag(item: Item, depth: number, state: number): Item {
  const flags = FLAGS_FOR[item.kind];
  if (!flags || item.needs || item.gift || depth < FLAGGED.from) return item;
  const rng = new Rng(hashSeed(state, 'flag', item.id));
  if (!rng.chance(FLAGGED.chance)) return item;
  item.needs = rng.pick(flags);
  if (item.kind === 'armor') item.def = (item.def ?? 0) + FLAGGED.bonus;
  else item.atk = (item.atk ?? 0) + FLAGGED.bonus;
  return item;
}

/**
 * Slice 3: boss wards, a soft gate. The hard step's boss (bet 019) has one ward, picked from
 * the world's seed; a hero with the matching flag ignores it, anyone else fights it much harder.
 * Never a lock: every ward can still be beaten.
 */
export const WARD = {
  /** Heavy arms, Thick hide: others deal this share of their damage. */
  hideMult: 0.5,
  /** Locks, Lock-bound armour: its defense + for others. */
  boundDef: 4,
  /** Wildcraft, Venom: its hits do this much more to others. */
  venom: 3,
  /** Runes, Rune ward: it regains this much HP every turn against others. */
  runeRegen: 3,
};

/** A world's ward for its hard-step boss, from its seed alone (nothing stored). */
export function wardOf(seed: number): SkillFlag {
  return new Rng(hashSeed(seed, 'ward')).pick(SKILL_FLAGS);
}

/** What a monster's ward does to this hero: all zeros (and ×1) when there is none or they hold the flag. */
export function wardOn(m: { ward?: SkillFlag }, p: Pick<Player, 'character'>): { dmgMult: number; def: number; venom: number; regen: number } {
  const none = { dmgMult: 1, def: 0, venom: 0, regen: 0 };
  if (!m.ward || flagsOf(p).includes(m.ward)) return none;
  if (m.ward === 'heavy') return { ...none, dmgMult: WARD.hideMult };
  if (m.ward === 'locks') return { ...none, def: WARD.boundDef };
  if (m.ward === 'wild') return { ...none, venom: WARD.venom };
  return { ...none, regen: WARD.runeRegen };
}

/**
 * Slice 4: one ability for each character besides the Scholar (who reads a hidden scale on
 * arrival, bet 026). Phil approved the doc's suggestions 2026-12-10.
 */
export const ABILITY = {
  /** Fighter, Steady: the first blow that lands from each foe does this share of its damage. */
  steady: 0.5,
  /** Forager, Forage: food found on arriving at each new floor (worlds with Hunger, from floor 2). */
  forage: 1,
  /** Rogue, Locks: every treasury and armoury holds one more Masterwork piece, locked: only Locks opens it. */
  vault: 1,
};
