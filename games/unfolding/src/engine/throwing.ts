/**
 * Bet 021: throwing (I-08). Throwing weapons come in stacks that sit in the pack (one slot per
 * kind) and are thrown along the same line as a bow's shot (the shared `Shot` in ranged.ts).
 *
 * The item model, kept as simple as endless arrows:
 * - Darts and javelins land where they stop (under the foe they hit, or where they fell) and
 *   come back into the stack when the hero walks over them, free, like gold. Nothing breaks.
 * - A fire flask is used up: it bursts where it stops and burns every foe within a tile of it.
 *   It never burns the hero.
 * - No slot to equip: throw from the pack (Throw, or Use), at the nearest foe in reach.
 *
 * The numbers live here, not in BALANCE, while the bet is open (a Kill deletes this file and its
 * hooks). Player-facing words: copy/throw-text.ts.
 */
import type { Item, Player } from './types.ts';
import type { Shot } from './ranged.ts';

/** Throwing weapon kinds, index for index with `key: 'thrown:i'` and copy/throw-text.ts. */
export interface ThrownDef {
  /** Damage of one throw (before the hero's level). */
  dmg: number;
  range: number;
  /** How many lie in a pile found on the floor: [least, most]. */
  pile: [number, number];
  /** Lands on the floor to be picked up again (false: used up). */
  lands: boolean;
  /** Tiles around where it stops that it also hits (0: just the one it hits). */
  burst: number;
  minDepth: number;
  /** How often a floor's pile is this kind, among the kinds this deep. */
  weight: number;
}

export const THROWN: ThrownDef[] = [
  { dmg: 2, range: 5, pile: [5, 8], lands: true, burst: 0, minDepth: 1, weight: 3 }, // darts
  { dmg: 5, range: 4, pile: [2, 3], lands: true, burst: 0, minDepth: 3, weight: 2 }, // javelins
  { dmg: 4, range: 4, pile: [1, 2], lands: false, burst: 1, minDepth: 2, weight: 2 }, // fire flasks
];

export const THROWING = {
  /** Floor 1 of a world of variables always has a pile of darts. */
  firstFloor: true as boolean,
  /** Chance a floor below 1 has a pile. */
  perFloor: 0.45,
  /** What a merchant asks for each one in a stack: [base, per damage point]. */
  price: [2, 1] as [number, number],
  /** Throw damage +1 for every this many hero levels past the first (as bows). */
  levelsPerDmg: 2,
};

export const isThrown = (item: Pick<Item, 'kind'> | null | undefined): boolean => item?.kind === 'thrown';

export function thrownDef(item: Pick<Item, 'key'>): ThrownDef {
  const i = Number(item.key?.split(':')[1] ?? 0);
  return THROWN[i] ?? THROWN[0];
}

/** The Shot one throw from this stack makes for this hero. */
export function throwShot(p: Pick<Player, 'level'>, item: Item): Shot {
  const def = thrownDef(item);
  const dmg = (item.atk ?? def.dmg) + Math.floor((Math.max(1, p.level) - 1) / THROWING.levelsPerDmg);
  return { range: item.range ?? def.range, dmg, cost: 1, pierce: false, from: item, thrown: true, lands: def.lands, burst: def.burst };
}

/** Index of a throwing kind for this depth, by weight. */
export function pickThrown(depth: number, roll: (weights: [number, number][]) => number): number {
  return roll(THROWN.map((d, i) => [i, d.minDepth <= depth ? d.weight : 0] as [number, number]).filter(([, w]) => w > 0));
}
