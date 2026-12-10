/**
 * Races (bet 027, idea I-16): a hero is a race (the body) plus a character (the training).
 * The race gives 7 stat points and one body trait; the character adds 3 points on top and
 * keeps its own trait (rules/characters.ts). Human plus any character gives exactly that
 * character's old numbers, so a hero with no race (the plain hero, the sim, old saves) plays
 * as before. No player-visible words here: names and lines live in copy/race-text.ts.
 */
import type { Player } from '../engine/types.ts';
import { has, type Derived, type RuleCtx } from './ctx.ts';

export type RaceId = 'human' | 'dwarf' | 'elf' | 'halfling';
export const RACE_IDS: RaceId[] = ['human', 'dwarf', 'elf', 'halfling'];

export interface RaceDef {
  id: RaceId;
  str: number;
  agi: number;
  vit: number;
  /** The body trait, applied after the character's. */
  derive(d: Derived, p: Player, ctx: RuleCtx): void;
}

/** Each body trait's numbers, in one place so copy/race-text.ts quotes them. */
export const BODY = {
  /** Max HP +. */
  human: { hp: 3 },
  /** Defense +. */
  dwarf: { defense: 1 },
  /** Sight + (a lit floor stays lit). */
  elf: { sight: 1 },
  /** Appetite × under Hunger; foes' chance to hit you ×. */
  halfling: { appetite: 0.75, enemyHit: 0.9 },
};

/** Human's points: a character's own numbers are Human's plus what the character adds. */
export const BASE = { str: 2, agi: 2, vit: 3 } as const;

export const RACES: Record<RaceId, RaceDef> = {
  // Even all round and hardy.
  human: { id: 'human', ...BASE, derive: (d) => void (d.maxHp += BODY.human.hp) },
  // Strong and stout, slow on their feet.
  dwarf: { id: 'dwarf', str: 3, agi: 1, vit: 3, derive: (d) => void (d.defense += BODY.dwarf.defense) },
  // Quick and keen-eyed, light of arm.
  elf: {
    id: 'elf',
    str: 1,
    agi: 3,
    vit: 3,
    derive: (d) => {
      if (Number.isFinite(d.sight)) d.sight += BODY.elf.sight;
    },
  },
  // Small, nimble and frugal, not sturdy.
  halfling: {
    id: 'halfling',
    str: 2,
    agi: 3,
    vit: 2,
    derive: (d, _p, ctx) => {
      if (has(ctx, 'hunger')) d.appetite *= BODY.halfling.appetite;
      d.enemyHit *= BODY.halfling.enemyHit;
    },
  },
};

/** What a race changes from Human's points: a character's stats are its own plus this. */
export function raceShift(id: RaceId): { str: number; agi: number; vit: number } {
  const r = RACES[id];
  return { str: r.str - BASE.str, agi: r.agi - BASE.agi, vit: r.vit - BASE.vit };
}
