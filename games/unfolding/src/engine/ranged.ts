/**
 * Bet 017: ranged weapons (I-22). A hero carries a bow (or sling, or crossbow) in a slot of its
 * own beside the melee weapon, and fires it along a line at a foe a few tiles away. Ammunition
 * never runs out, like Shattered Pixel Dungeon's Spirit Bow: no counting, no picking up, no
 * "out of ammo". Shots hit weaker than a good melee weapon and grow with the hero's level.
 *
 * The fire path is shared: a `Shot` says how far, how hard and with what (the item whose
 * enchantments and curses ride along). Ranged magic (I-23) adds a staff or wand that makes a
 * `Shot` of its own and pays in charges; the aim, the line and the hit stay the same.
 *
 * The numbers live here, not in BALANCE, while the bet is open (a Kill deletes this file and its
 * hooks). Player-facing words: copy/ranged-text.ts.
 */
import type { Item, Player } from './types.ts';

/** Launcher kinds, index for index with `key: 'bow:i'` and the names in copy/ranged-text.ts. */
export interface BowDef {
  /** Base damage of a shot (before the hero's level). */
  dmg: number;
  /** Tiles a shot flies. */
  range: number;
  /** Turns a shot takes (a crossbow is slow to load). */
  cost: number;
  minDepth: number;
}

export const BOWS: BowDef[] = [
  { dmg: 1, range: 4, cost: 1, minDepth: 1 }, // sling
  { dmg: 2, range: 5, cost: 1, minDepth: 1 }, // short bow
  { dmg: 3, range: 6, cost: 1, minDepth: 3 }, // longbow
  { dmg: 5, range: 5, cost: 2, minDepth: 4 }, // crossbow
];

export const RANGED = {
  /** Shot damage +1 for every this many hero levels past the first. */
  levelsPerDmg: 2,
  /** Floor 1 of a world of variables always has a launcher lying on it (a sling or short bow). */
  firstFloor: true as boolean,
  /** Chance a floor below 2 has one (bow or staff). */
  perFloor: 0.3,
  /** What a merchant asks: [base, per damage point]. */
  price: [10, 4] as [number, number],
};

/**
 * One aimed attack: how far it flies, how hard it hits, how long it takes, whether it passes
 * through bodies, and the item it comes from (its enchantments and curses apply to the hit).
 */
export interface Shot {
  range: number;
  dmg: number;
  cost: number;
  pierce: boolean;
  /** Bet 018: turns a hit stuns the foe. */
  stun?: number;
  from: Item;
  /** Bet 018: each use spends one of the item's charges. */
  charged?: boolean;
  /** Bet 021: thrown from a stack in the pack; each throw takes one from it. */
  thrown?: boolean;
  /** Bet 021: the thrown thing lands where it stops, to be picked up again. */
  lands?: boolean;
  /** Bet 021: it bursts where it stops, also hitting every foe this many tiles around. */
  burst?: number;
}

/** The launcher def for a bow item. */
export function bowDef(item: Item): BowDef {
  const i = Number(item.key?.split(':')[1] ?? 0);
  return BOWS[i] ?? BOWS[0];
}

/** Damage of a shot from this bow for this hero: the bow's own (Enchant scrolls included), plus level. */
export function shotDamage(p: Pick<Player, 'level'>, bow: Item): number {
  return (bow.atk ?? 0) + Math.floor((Math.max(1, p.level) - 1) / RANGED.levelsPerDmg);
}

/** The shot the hero's ranged slot makes (a bow's arrow or a staff's bolt), or null without one. */
export function bowShot(p: Player): Shot | null {
  const bow = p.bow;
  if (!bow) return null;
  if (bow.kind === 'staff') {
    const def = staffDef(bow);
    return { range: bow.range ?? def.range, dmg: shotDamage(p, bow), cost: 1, pierce: def.pierce, stun: def.stun, from: bow, charged: true };
  }
  const def = bowDef(bow);
  return { range: bow.range ?? def.range, dmg: shotDamage(p, bow), cost: def.cost, pierce: false, from: bow };
}

/**
 * Bet 018: ranged magic (I-23). A staff goes in the same ranged slot as a bow and fires a bolt
 * down the same line. It holds a few charges that refill by themselves, one every `recharge`
 * turns, whether wielded or carried (Brogue's staffs, Shattered Pixel Dungeon's wands): it
 * never runs out for good. Index for index with `key: 'staff:i'` and copy/ranged-text.ts.
 */
export interface StaffDef {
  dmg: number;
  range: number;
  charges: number;
  /** Turns per charge regained. */
  recharge: number;
  /** The bolt passes through every body on its line. */
  pierce: boolean;
  /** Turns a hit stuns the foe. */
  stun: number;
  minDepth: number;
}

export const STAFFS: StaffDef[] = [
  { dmg: 4, range: 6, charges: 3, recharge: 12, pierce: false, stun: 0, minDepth: 2 }, // Firebolt
  { dmg: 3, range: 5, charges: 3, recharge: 15, pierce: true, stun: 0, minDepth: 2 }, // Lightning
  { dmg: 2, range: 5, charges: 3, recharge: 12, pierce: false, stun: 2, minDepth: 2 }, // Frost
];

export const MAGIC = {
  /** Floor 2 of a world of variables always has a staff lying on it. */
  secondFloor: true as boolean,
  /** Below floor 2, a launcher lying there is a staff this often. */
  staffShare: 0.4,
  /** What a merchant asks: [base, per damage point]. */
  price: [16, 4] as [number, number],
};

export function staffDef(item: Item): StaffDef {
  const i = Number(item.key?.split(':')[1] ?? 0);
  return STAFFS[i] ?? STAFFS[0];
}

/** Bet 018: staffs regain a charge every `recharge` turns. Called once a turn. */
export function rechargeStaffs(p: Player, turn: number) {
  for (const it of [p.bow, ...p.inventory]) {
    if (it?.kind !== 'staff') continue;
    const def = staffDef(it);
    const max = it.maxCharges ?? def.charges;
    if ((it.charges ?? 0) < max && turn % def.recharge === 0) it.charges = (it.charges ?? 0) + 1;
  }
}

/** Turns until a staff's next charge. */
export function nextCharge(item: Item, turn: number): number {
  const r = staffDef(item).recharge;
  return r - (turn % r) || r;
}

/** Index of a launcher kind for this depth, favouring the newest unlocked. */
export function pickBow(depth: number, roll: (weights: [number, number][]) => number): number {
  const ok = BOWS.map((d, i) => [d, i] as const).filter(([d]) => d.minDepth <= depth);
  return roll(ok.map(([, i], k) => [i, 1 + k] as [number, number]));
}
