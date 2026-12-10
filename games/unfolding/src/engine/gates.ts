/**
 * Bet 019: gated floors (idea I-21), soft gates. A world of variables comes in steps of
 * floors (BALANCE.bosses.every), with a boss guarding the stairs at the bottom of each. Step
 * `GATES.at` (floors 7–9) is the hard step, the Ruling family's stronghold: most foes there
 * are of that family, every foe is made `GATES.deeper` floors deeper, and its boss is tougher
 * still. Nothing is locked: the step is just hard to get into
 * and through.
 *
 * What makes it easier comes from another world: a weapon of Slaying against this world's
 * Ruling family (2x damage to the boss and to most of the step's foes). That kind of Slaying
 * is never found in this world. To make sure it can be found, a Slaying weapon lies beside
 * every world's portal, against some other family; the world cards show which.
 *
 * Seeded from the world alone, so nothing is stored. The numbers live here while the bet is
 * open (a Kill deletes this file and its hooks). Words: copy/gate-text.ts.
 */
import { BALANCE as B } from './balance.ts';
import { SLAYABLE } from './enchantments.ts';
import { hashSeed, Rng } from './rng.ts';
import { wardOf, type SkillFlag } from './flags.ts';
import type { Item, MonsterKind, Player, World } from './types.ts';

export const GATES = {
  /** The hard step: 3 → floors 7–9 when steps are 3 floors. */
  at: 3,
  /** Every foe on the hard step is made this many floors deeper. */
  deeper: 6,
  /** Share of the hard step's foes that are the Ruling family (its stronghold). */
  family: 0.75,
  /** The hard step's boss: HP × and attack + (instead of BALANCE.bosses' hp and atk). */
  boss: { hp: 8, atk: 4 },
};

export interface Gate {
  /** The hard step's first and last floor (its boss guards the last floor's stairs). */
  from: number;
  to: number;
  /** The Ruling family: a weapon that slays it is the help from another world. */
  family: MonsterKind;
  /** Bet 027 slice 3: the ward on the hard step's boss, and the skill flag that breaks it. */
  ward: SkillFlag;
}

/** This world's hard step, or null (an older kind of world, or one that ends before it). */
export function gateOf(world: World): Gate | null {
  if (!world.model) return null;
  const to = B.bosses.every * GATES.at;
  const from = to - B.bosses.every + 1;
  if (!world.heart || world.heart < from) return null;
  return { from, to: Math.min(to, world.heart), family: world.model.descriptors.family, ward: wardOf(world.seed) };
}

/** Is this floor on the world's hard step? */
export function onHardStep(world: World, depth: number): boolean {
  const gate = gateOf(world);
  return !!gate && depth >= gate.from && depth <= gate.to;
}

/** The family the Slaying weapon beside this world's portal slays: never its own Ruling family. */
export function giftOf(world: World): MonsterKind {
  const own = world.model?.descriptors.family;
  return new Rng(hashSeed(world.seed, 'gate-gift')).pick(SLAYABLE.filter((k) => k !== own));
}

/** Does this piece slay `family`? */
export function slays(item: Item | null | undefined, family: MonsterKind): boolean {
  return !!item && (item.kind === 'weapon' || item.kind === 'bow') && item.enchant === 'slaying' && item.slays === family;
}

/** Does the hero hold or carry a weapon that slays `family`? */
export function carriesSlayer(p: Player, family: MonsterKind): boolean {
  return slays(p.weapon, family) || slays(p.bow, family) || p.inventory.some((i) => slays(i, family));
}

/**
 * Slice 2: would help from another world make sense for this hero? Their world has a hard step
 * they haven't reached yet, and they carry nothing that slays its family.
 */
export function needsHelp(world: World, p: Player, depth: number): boolean {
  const gate = gateOf(world);
  return !!gate && depth < gate.from && !carriesSlayer(p, gate.family);
}

/** Slice 2: does `there` hold the help `home`'s hard step needs (its portal gift slays home's family)? */
export function holdsHelp(there: World, home: World): boolean {
  const gate = gateOf(home);
  return !!gate && !!there.model && giftOf(there) === gate.family;
}
